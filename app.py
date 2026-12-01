import os
import sqlite3
from flask import Flask, render_template, request, redirect, url_for, flash, abort, session
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "kunci-rahasia-lokal")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "portofolio.db")
LEVELS = ["Pemula", "Menengah", "Mahir"]

ADMIN_USER = os.environ.get("ADMIN_USER", "admin")
ADMIN_PASS_HASH = generate_password_hash(os.environ.get("ADMIN_PASS", "admin123"))

TABEL = {
    "skills": {
        "judul": "Skills",
        "kolom": [
            {"nama": "nama", "label": "Nama skill", "tipe": "text", "wajib": True, "maks": 50},
            {"nama": "level", "label": "Level", "tipe": "pilihan", "wajib": True, "maks": 20, "pilihan": LEVELS},
        ],
    },
    "projects": {
        "judul": "Proyek",
        "kolom": [
            {"nama": "judul", "label": "Judul proyek", "tipe": "text", "wajib": True, "maks": 100},
            {"nama": "deskripsi", "label": "Deskripsi", "tipe": "textarea", "wajib": True, "maks": 500},
            {"nama": "link", "label": "Link (opsional)", "tipe": "url", "wajib": False, "maks": 200},
        ],
    },
    "experiences": {
        "judul": "Pengalaman",
        "kolom": [
            {"nama": "posisi", "label": "Posisi", "tipe": "text", "wajib": True, "maks": 100},
            {"nama": "instansi", "label": "Instansi", "tipe": "text", "wajib": True, "maks": 100},
            {"nama": "periode", "label": "Periode", "tipe": "text", "wajib": True, "maks": 50},
            {"nama": "rating", "label": "Nilai (1-10)", "tipe": "pilihan", "wajib": True, "maks": 2, "pilihan": [str(n) for n in range(1, 11)]},
            {"nama": "deskripsi", "label": "Poin pengalaman (1 baris = 1 poin, maks. 5)", "tipe": "textarea", "wajib": False, "maks": 500, "maks_poin": 5},
        ],
    },
    "education": {
        "judul": "Pendidikan",
        "kolom": [
            {"nama": "institusi", "label": "Institusi", "tipe": "text", "wajib": True, "maks": 100},
            {"nama": "jurusan", "label": "Jurusan", "tipe": "text", "wajib": True, "maks": 100},
            {"nama": "periode", "label": "Periode", "tipe": "text", "wajib": True, "maks": 50},
        ],
    },
}

def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn

def get_all(nama_tabel):
    if nama_tabel not in TABEL:
        abort(404)
    conn = get_db()
    data = conn.execute(f"SELECT * FROM {nama_tabel} ORDER BY id").fetchall()
    conn.close()
    return data

def init_db():
    conn = get_db()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nama TEXT NOT NULL,
        level TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        judul TEXT NOT NULL,
        deskripsi TEXT NOT NULL,
        link TEXT
    );
    CREATE TABLE IF NOT EXISTS experiences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        posisi TEXT NOT NULL,
        instansi TEXT NOT NULL,
        periode TEXT NOT NULL,
        rating INTEGER NOT NULL DEFAULT 10,
        deskripsi TEXT
    );
    CREATE TABLE IF NOT EXISTS education (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        institusi TEXT NOT NULL,
        jurusan TEXT NOT NULL,
        periode TEXT NOT NULL
    );
    """)
    # Migrasi: database lama belum punya kolom rating di tabel experiences
    kolom_ada = [r["name"] for r in conn.execute("PRAGMA table_info(experiences)")]
    if "rating" not in kolom_ada:
        conn.execute("ALTER TABLE experiences ADD COLUMN rating INTEGER NOT NULL DEFAULT 10")
    if conn.execute("SELECT COUNT(*) FROM skills").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO skills (nama, level) VALUES (?, ?)",
            [("Fotografi", "Mahir"), ("Videografi", "Menengah"),
             ("Desain Grafis", "Mahir"), ("UI/UX", "Menengah"), ("Website", "Pemula")])
        conn.execute(
            "INSERT INTO projects (judul, deskripsi, link) VALUES (?, ?, ?)",
            ("Proyek Contoh", "Ganti dengan proyek aslimu.", ""))
    conn.commit()
    conn.close()

init_db()

def rapikan_poin(teks):
    """Pecah teks per baris, buang baris kosong dan tanda awal (-, *, bullet)."""
    hasil = []
    for baris in teks.splitlines():
        baris = baris.strip().lstrip("-•* ").strip()
        if baris:
            hasil.append(baris)
    return hasil

def ambil_form(kolom):
    isi = {}
    for k in kolom:
        nilai = request.form.get(k["nama"], "").strip()
        if k.get("maks_poin"):
            nilai = "\n".join(rapikan_poin(nilai))
        isi[k["nama"]] = nilai
    return isi

def validasi(kolom, isi):
    for k in kolom:
        nilai = isi[k["nama"]]
        if k["wajib"] and not nilai:
            return f"{k['label']} wajib diisi."
        if k.get("maks_poin") and len(nilai.splitlines()) > k["maks_poin"]:
            return f"{k['label']}: maksimal {k['maks_poin']} poin (satu poin per baris)."
        if len(nilai) > k["maks"]:
            return f"{k['label']} maksimal {k['maks']} karakter."
        if k["tipe"] == "pilihan" and nilai not in k["pilihan"]:
            return f"{k['label']} tidak valid."
        if k["tipe"] == "url" and nilai and not nilai.startswith(("http://", "https://")):
            return f"{k['label']} harus diawali http:// atau https://"
    return None

@app.route("/")
def home():
    conn = get_db()
    skills = conn.execute("SELECT * FROM skills ORDER BY id").fetchall()
    projects = conn.execute("SELECT * FROM projects ORDER BY id DESC").fetchall()
    experiences = conn.execute("SELECT * FROM experiences ORDER BY id DESC").fetchall()
    education = conn.execute("SELECT * FROM education ORDER BY id DESC").fetchall()
    conn.close()
    return render_template("index.html", nama="Fathi Rizqy Ramadhan", skills=skills,
                           projects=projects, experiences=experiences, education=education)

@app.route("/admin")
def admin():
    conn = get_db()
    data = {}
    for nama_tabel in TABEL:
        data[nama_tabel] = conn.execute(f"SELECT * FROM {nama_tabel} ORDER BY id").fetchall()
    conn.close()
    return render_template("admin/dashboard.html", tabel=TABEL, data=data)

@app.route("/admin/<nama_tabel>/tambah", methods=["GET", "POST"])
def tambah(nama_tabel):
    if nama_tabel not in TABEL:
        abort(404)
    cfg = TABEL[nama_tabel]
    isi = None
    if request.method == "POST":
        isi = ambil_form(cfg["kolom"])
        error = validasi(cfg["kolom"], isi)
        if error:
            flash(error, "error")
        else:
            kolom = [k["nama"] for k in cfg["kolom"]]
            sql = f"INSERT INTO {nama_tabel} ({', '.join(kolom)}) VALUES ({', '.join('?' for _ in kolom)})"
            conn = get_db()
            conn.execute(sql, [isi[c] for c in kolom])
            conn.commit()
            conn.close()
            flash(f"Data {cfg['judul']} berhasil ditambahkan.", "ok")
            return redirect(url_for("admin"))
    return render_template("admin/form.html", judul=f"Tambah {cfg['judul']}", kolom=cfg["kolom"], isi=isi)

@app.route("/admin/<nama_tabel>/<int:id>/edit", methods=["GET", "POST"])
def edit(nama_tabel, id):
    if nama_tabel not in TABEL:
        abort(404)
    cfg = TABEL[nama_tabel]
    conn = get_db()
    baris = conn.execute(f"SELECT * FROM {nama_tabel} WHERE id = ?", (id,)).fetchone()
    if baris is None:
        conn.close()
        abort(404)
    isi = dict(baris)
    if request.method == "POST":
        isi = ambil_form(cfg["kolom"])
        error = validasi(cfg["kolom"], isi)
        if error:
            flash(error, "error")
        else:
            kolom = [k["nama"] for k in cfg["kolom"]]
            set_sql = ", ".join(f"{c} = ?" for c in kolom)
            conn.execute(f"UPDATE {nama_tabel} SET {set_sql} WHERE id = ?", [isi[c] for c in kolom] + [id])
            conn.commit()
            conn.close()
            flash(f"Data {cfg['judul']} berhasil diperbarui.", "ok")
            return redirect(url_for("admin"))
    conn.close()
    return render_template("admin/form.html", judul=f"Edit {cfg['judul']}", kolom=cfg["kolom"], isi=isi)

@app.route("/admin/<nama_tabel>/<int:id>/hapus", methods=["POST"])
def hapus(nama_tabel, id):
    if nama_tabel not in TABEL:
        abort(404)
    conn = get_db()
    conn.execute(f"DELETE FROM {nama_tabel} WHERE id = ?", (id,))
    conn.commit()
    conn.close()
    flash("Data berhasil dihapus.", "ok")
    return redirect(url_for("admin"))

@app.before_request
def lindungi_admin():
    if request.path.startswith("/admin") and not session.get("login"):
        flash("Silakan masuk dulu.", "error")
        return redirect(url_for("login"))

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        if username == ADMIN_USER and check_password_hash(ADMIN_PASS_HASH, password):
            session["login"] = True
            flash("Berhasil masuk.", "ok")
            return redirect(url_for("admin"))
        flash("Username atau password salah.", "error")
    return render_template("login.html")

@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    flash("Anda sudah keluar.", "ok")
    return redirect(url_for("home"))

@app.route("/about")
def halaman_about():
    return render_template("halaman/about.html")

@app.route("/skills")
def halaman_skills():
    return render_template("halaman/skills.html", data=get_all("skills"))

@app.route("/proyek")
def halaman_proyek():
    return render_template("halaman/proyek.html", data=get_all("projects"))

@app.route("/pengalaman")
def halaman_pengalaman():
    return render_template("halaman/pengalaman.html", data=get_all("experiences"))

@app.route("/pendidikan")
def halaman_pendidikan():
    return render_template("halaman/pendidikan.html", data=get_all("education"))

if __name__ == "__main__":
    app.run(debug=True)