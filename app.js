/* ==========================================================================
   BODYVERSE — CORE APPLICATION LOGIC (app.js)
   Dilengkapi Jeda Acak (Anti-Lag Submit Bareng), Auto-Retry & Sinkron Refresh
   ========================================================================== */

const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbwHJdenNXUYd98DSWJ04IGe5GoJj49uomRYRQAC7YNCr8a0rewRRi_Is18xxkgsvf56/exec";

// Kunci URL Rahasia untuk langsung membuka Panel Peneliti tanpa login manual
const KUNCI_PANEL_PENELITI = "BV-PENELITI-2026";

const AKUN_BAWAAN = [
    {
        kode: "YOGA",
        username: "YOGA",
        password: "yoga1234",
        nama: "Muhammad Yoga Dwi Nugraha (Peneliti)",
        usia: "21",
        jk: "Laki-laki",
        durasi: "1 - 3 Jam per hari",
        isAdmin: true
    },
    {
        kode: "DEMOYOGA",
        username: "DEMOYOGA",
        password: "demoyoga",
        nama: "Akun Demo Peneliti 1 (Yoga)",
        usia: "20",
        jk: "Laki-laki",
        durasi: "1 - 3 Jam per hari",
        isDemo: true
    },
    {
        kode: "DEMOTEMAN",
        username: "DEMOTEMAN",
        password: "demoteman",
        nama: "Akun Demo Peneliti 2 (Rekan)",
        usia: "19",
        jk: "Perempuan",
        durasi: "1 - 3 Jam per hari",
        isDemo: true
    }
];

let modeSesiAktif = 1;
let akunSedangLogin = null;
let breathInterval = null;
let adminRespondenList = [];

let statusSesiUser = {
    sesi1Done: false,
    verifikasiSesi2: false,
    sesi2Done: false,
    verifikasiSesi3: false,
    sesi3Done: false,
    reopenSesi1: false,
    reopenSesi2: false,
    reopenSesi3: false,
    savedData: null
};

const allViews = [
    'view-login', 'view-home', 'view-admin',
    'view-sesi-1', 'view-sesi1-done',
    'view-sesi-2', 'view-sesi2-done',
    'view-sesi-3', 'view-surat-tubuh', 'view-sesi3-done'
];

function isFullAccessAccount(akun) {
    if (!akun) return false;
    const k = (akun.kode || akun.username || '').toUpperCase();
    return k === 'YOGA' || k === 'DEMOYOGA' || k === 'DEMOTEMAN' || Boolean(akun.isAdmin) || Boolean(akun.isDemo);
}

// =========================================================================
// HELPER ANTI-LAG: JEDA ACAK (JITTER) & AUTO-RETRY KE GOOGLE APPS SCRIPT
// =========================================================================
function jedaAcak(minMs = 300, maxMs = 1800) {
    const durasi = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
    return new Promise(resolve => setTimeout(resolve, durasi));
}

async function fetchSheetDenganRetry(payload, maxPercobaan = 3) {
    let errorTerakhir = null;
    for (let percobaan = 1; percobaan <= maxPercobaan; percobaan++) {
        try {
            const res = await fetch(GOOGLE_SHEET_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } catch (err) {
            errorTerakhir = err;
            if (percobaan < maxPercobaan) {
                await jedaAcak(600 * percobaan, 1500 * percobaan);
            }
        }
    }
    throw errorTerakhir;
}

window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const panelKey = (params.get('panel') || '').trim();

    if (panelKey && panelKey === KUNCI_PANEL_PENELITI) {
        // Bersihkan query parameter ?panel=... di address bar agar tidak terlihat orang lain
        if (window.history && window.history.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
        const akunPeneliti = AKUN_BAWAAN.find(a => a.isAdmin);
        setBerhasilLogin(akunPeneliti, false);
        return;
    }

    cekSesiLoginTersimpan();
});

// =========================================================================
// 1. AUTENTIKASI LOGIN & REGISTER (KODE UNIK & VALIDASI USIA 15 - 20 TAHUN)
// =========================================================================
function switchAuthTab(mode) {
    const tabLogin = document.getElementById('tab-auth-login');
    const tabReg = document.getElementById('tab-auth-register');
    const boxLogin = document.getElementById('form-login-box');
    const boxReg = document.getElementById('form-register-box');

    if (mode === 'login') {
        tabLogin.className = "py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all bg-white text-[#008767] shadow-sm";
        tabReg.className = "py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all text-slate-600 hover:text-[#008767]";
        boxLogin.classList.remove('hidden');
        boxReg.classList.add('hidden');
    } else {
        tabReg.className = "py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all bg-white text-[#008767] shadow-sm";
        tabLogin.className = "py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all text-slate-600 hover:text-[#008767]";
        boxReg.classList.remove('hidden');
        boxLogin.classList.add('hidden');
    }
}

function togglePasswordVisibility(inputId, btnId) {
    const inputEl = document.getElementById(inputId);
    const btnEl = document.getElementById(btnId);
    if (!inputEl || !btnEl) return;

    const isHidden = inputEl.type === "password";
    inputEl.type = isHidden ? "text" : "password";

    if (isHidden) {
        btnEl.innerHTML = `
            <svg class="w-5 h-5 text-[#008767]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
            </svg>
        `;
    } else {
        btnEl.innerHTML = `
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/>
            </svg>
        `;
    }
}

async function prosesLogin() {
    const kode = document.getElementById('login-kode').value.trim().toUpperCase();
    const pass = document.getElementById('login-password').value.trim();

    if (!kode || !pass) {
        alert('Mohon masukkan Kode Unik dan Password kamu.');
        return;
    }

    const cekBawaan = AKUN_BAWAAN.find(a => a.kode.toUpperCase() === kode && a.password === pass);
    if (cekBawaan) {
        await setBerhasilLogin({ ...cekBawaan }, false);
        return;
    }

    const btn = document.getElementById('btn-submit-login');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Menyiapkan akses login...';

    try {
        await jedaAcak(200, 1200);
        btn.innerText = 'Memeriksa Kode Unik di Database...';

        const result = await fetchSheetDenganRetry({
            tipeSesi: "LOGIN_AKUN",
            kode: kode,
            username: kode,
            password: pass
        });

        if (result.status === "success" && result.user) {
            const userObj = {
                ...result.user,
                kode: (result.user.kode || result.user.username || kode).toUpperCase(),
                username: (result.user.username || result.user.kode || kode).toUpperCase()
            };
            await setBerhasilLogin(userObj, true);
        } else {
            alert(result.message || 'Kode Unik atau Password salah!');
        }
    } catch (err) {
        const akunLokal = JSON.parse(localStorage.getItem('bodyverse_users') || '[]');
        const ditemukanLokal = akunLokal.find(a => (a.kode || a.username || '').toUpperCase() === kode && a.password === pass);
        if (ditemukanLokal) {
            await setBerhasilLogin(ditemukanLokal, true);
        } else {
            alert('Gagal memverifikasi akun. Silakan refresh Chrome lalu coba lagi.');
        }
    } finally {
        btn.disabled = false;
        btn.innerText = 'Masuk ke BodyVerse →';
    }
}

async function prosesRegister() {
    const kode = document.getElementById('reg-kode').value.trim().toUpperCase();
    const pass = document.getElementById('reg-password').value.trim();
    const nama = document.getElementById('reg-nama').value.trim();
    const usiaRaw = document.getElementById('reg-usia').value.trim();
    const usia = Number(usiaRaw);
    const jk = document.getElementById('reg-jk').value;
    const durasi = document.getElementById('reg-durasi').value;

    if (!kode || !pass || !nama || !usiaRaw || !jk || !durasi) {
        alert('Mohon lengkapi seluruh kolom pendaftaran Kode Unik.');
        return;
    }

    if (pass.length < 6) {
        alert('Password wajib minimal 6 karakter!');
        return;
    }

    // Validasi ketat usia wajib 15 sampai 20 tahun
    if (!Number.isInteger(usia) || usia < 15 || usia > 20) {
        alert('Gagal membuat akun! Usia responden wajib antara 15 sampai 20 tahun.');
        return;
    }

    const btn = document.getElementById('btn-submit-register');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Menyiapkan antrean pendaftaran...';

    const akunBaru = {
        tipeSesi: "REGISTER_AKUN",
        tanggal: new Date().toLocaleString('id-ID'),
        kode: kode,
        username: kode,
        password: pass,
        nama: nama,
        usia: String(usia),
        jk: jk,
        durasi: durasi
    };

    try {
        await jedaAcak(300, 1600);
        btn.innerText = 'Mendaftarkan Kode Unik ke Database...';

        const result = await fetchSheetDenganRetry(akunBaru);

        if (result.status === "error") {
            alert(result.message);
            return;
        }

        const akunLokal = JSON.parse(localStorage.getItem('bodyverse_users') || '[]');
        akunLokal.push({ kode, username: kode, password: pass, nama, usia: String(usia), jk, durasi });
        localStorage.setItem('bodyverse_users', JSON.stringify(akunLokal));

        await setBerhasilLogin({ kode, username: kode, nama, usia: String(usia), jk, durasi }, true);
    } catch (err) {
        alert('Gagal mendaftar. Silakan refresh Chrome lalu coba lagi.');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Daftar Kode Unik & Masuk →';
    }
}

async function setBerhasilLogin(akun, tampilkanPetunjukAwal = false) {
    const kodeFix = (akun.kode || akun.username || '').toUpperCase();
    akun.kode = kodeFix;
    akun.username = kodeFix;
    akunSedangLogin = akun;
    sessionStorage.setItem('bodyverse_active_user', JSON.stringify(akun));

    const elGreetingNama = document.getElementById('greeting-nama');
    const elGreetingKode = document.getElementById('greeting-kode');
    if (elGreetingNama) elGreetingNama.innerText = akun.nama || 'Responden';
    if (elGreetingKode) elGreetingKode.innerText = kodeFix;

    isiIdentitasLembarSesi();

    document.getElementById('btn-logout').classList.remove('hidden');
    const btnPetunjuk = document.getElementById('btn-nav-petunjuk');
    if (btnPetunjuk) btnPetunjuk.classList.remove('hidden');

    if (kodeFix === 'YOGA' || akun.isAdmin) {
        document.getElementById('btn-nav-admin').classList.remove('hidden');
        bukaDashboardAdmin();
        return;
    } else {
        document.getElementById('btn-nav-admin').classList.add('hidden');
    }

    showView('view-home', 'Beranda Utama', 15);
    await sinkronisasiProgresDariServer();

    if (tampilkanPetunjukAwal) {
        bukaModalPetunjuk();
    }
}

function isiIdentitasLembarSesi() {
    if (!akunSedangLogin) return;
    const tglSekarang = new Date().toLocaleDateString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric'
    });
    [1, 2, 3].forEach(no => {
        const elNama = document.getElementById(`s${no}-meta-nama`);
        const elUsia = document.getElementById(`s${no}-meta-usia`);
        const elTgl = document.getElementById(`s${no}-meta-tanggal`);
        if (elNama) elNama.innerText = akunSedangLogin.nama || '-';
        if (elUsia) elUsia.innerText = `${akunSedangLogin.usia || '-'} tahun`;
        if (elTgl) elTgl.innerText = tglSekarang;
    });
}

function cekSesiLoginTersimpan() {
    const tersimpan = sessionStorage.getItem('bodyverse_active_user');
    if (tersimpan) {
        setBerhasilLogin(JSON.parse(tersimpan), false);
    } else {
        showView('view-login', 'Akses Terkunci', 5);
    }
}

function logoutAkun() {
    sessionStorage.removeItem('bodyverse_active_user');
    akunSedangLogin = null;
    document.getElementById('login-kode').value = '';
    document.getElementById('login-password').value = '';
    document.getElementById('btn-logout').classList.add('hidden');
    document.getElementById('btn-nav-admin').classList.add('hidden');
    const btnPetunjuk = document.getElementById('btn-nav-petunjuk');
    if (btnPetunjuk) btnPetunjuk.classList.add('hidden');
    showView('view-login', 'Akses Terkunci', 5);
}

// =========================================================================
// 2. SINKRONISASI STATUS 3 SESI & BUKA ULANG (VIA REFRESH CHROME)
// =========================================================================
async function sinkronisasiProgresDariServer() {
    if (!akunSedangLogin) return;
    const kodeUser = (akunSedangLogin.kode || akunSedangLogin.username || '').toUpperCase();
    const syncText = document.getElementById('sync-indicator-text');
    if (syncText) syncText.innerText = 'Refresh Chrome untuk sinkronisasi';

    // Akun Peneliti & Akun Demo selalu membuka seluruh Sesi 1 - 3 tanpa kunci
    if (isFullAccessAccount(akunSedangLogin)) {
        statusSesiUser = {
            sesi1Done: false,
            verifikasiSesi2: true,
            sesi2Done: false,
            verifikasiSesi3: true,
            sesi3Done: false,
            reopenSesi1: true,
            reopenSesi2: true,
            reopenSesi3: true,
            savedData: null
        };
        perbaruiTampilanKartu3Sesi();
        if (syncText) syncText.innerText = akunSedangLogin.isDemo ? 'Mode Demo: Semua sesi terbuka' : 'Refresh Chrome untuk sinkronisasi';
        return;
    }

    try {
        await jedaAcak(150, 1000);
        const result = await fetchSheetDenganRetry({
            tipeSesi: "CEK_STATUS_SESI",
            kode: kodeUser,
            username: kodeUser,
            namaResponden: akunSedangLogin.nama
        });
        if (result.status === "success" && result.progres) {
            statusSesiUser = result.progres;
            localStorage.setItem(`bv_prog_${kodeUser}`, JSON.stringify(statusSesiUser));
            isiKembaliDataRefleksiJikaAda();
        }
    } catch (e) {
        const cadangan = localStorage.getItem(`bv_prog_${kodeUser}`);
        if (cadangan) {
            statusSesiUser = JSON.parse(cadangan);
            isiKembaliDataRefleksiJikaAda();
        }
    } finally {
        if (syncText) syncText.innerText = 'Refresh Chrome untuk sinkronisasi';
        perbaruiTampilanKartu3Sesi();
    }
}

function isiKembaliDataRefleksiJikaAda() {
    const sd = statusSesiUser.savedData;
    if (!sd) return;

    if (sd.s1IndraBisa) document.getElementById('s1-indra-bisa').value = sd.s1IndraBisa;
    if (sd.s1GerakBisa) document.getElementById('s1-gerak-bisa').value = sd.s1GerakBisa;
    if (sd.s1IndraPenting) document.getElementById('s1-indra-penting').value = sd.s1IndraPenting;
    if (sd.s1GerakPenting) document.getElementById('s1-gerak-penting').value = sd.s1GerakPenting;

    if (sd.s2KerjaBisa) document.getElementById('s2-kerja-bisa').value = sd.s2KerjaBisa;
    if (sd.s2KaryaBisa) document.getElementById('s2-karya-bisa').value = sd.s2KaryaBisa;
    if (sd.s2KerjaPenting) document.getElementById('s2-kerja-penting').value = sd.s2KerjaPenting;
    if (sd.s2KaryaPenting) document.getElementById('s2-karya-penting').value = sd.s2KaryaPenting;

    if (sd.s3KomunikasiBisa) document.getElementById('s3-komunikasi-bisa').value = sd.s3KomunikasiBisa;
    if (sd.s3RawatBisa) document.getElementById('s3-rawat-bisa').value = sd.s3RawatBisa;
    if (sd.s3KomunikasiPenting) document.getElementById('s3-komunikasi-penting').value = sd.s3KomunikasiPenting;
    if (sd.s3RawatPenting) document.getElementById('s3-rawat-penting').value = sd.s3RawatPenting;
    if (sd.suratTubuh && document.getElementById('surat-tubuh-input')) {
        document.getElementById('surat-tubuh-input').value = sd.suratTubuh;
    }
}

function perbaruiTampilanKartu3Sesi() {
    const p1 = document.getElementById('status-pill-1');
    const p2 = document.getElementById('status-pill-2');
    const p3 = document.getElementById('status-pill-3');

    if (statusSesiUser.sesi1Done && statusSesiUser.reopenSesi1) {
        p1.innerText = "🔄 Dibuka Ulang";
        p1.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 w-fit";
    } else if (statusSesiUser.sesi1Done) {
        p1.innerText = "✅ Selesai";
        p1.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 w-fit";
    } else {
        p1.innerText = "🔓 Terbuka";
        p1.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-white text-[#008767] border border-emerald-200 w-fit";
    }

    if (statusSesiUser.sesi2Done && statusSesiUser.reopenSesi2) {
        p2.innerText = "🔄 Dibuka Ulang";
        p2.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 w-fit";
    } else if (statusSesiUser.sesi2Done) {
        p2.innerText = "✅ Selesai";
        p2.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 w-fit";
    } else if ((statusSesiUser.sesi1Done && statusSesiUser.verifikasiSesi2) || isFullAccessAccount(akunSedangLogin)) {
        p2.innerText = "🔓 Terbuka";
        p2.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-white text-[#008767] border border-emerald-200 w-fit";
    } else if (statusSesiUser.sesi1Done && !statusSesiUser.verifikasiSesi2) {
        p2.innerText = "⏳ Tunggu ACC";
        p2.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 w-fit";
    } else {
        p2.innerText = "🔒 Terkunci";
        p2.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-white text-slate-600 border border-emerald-100 w-fit";
    }

    if (statusSesiUser.sesi3Done && statusSesiUser.reopenSesi3) {
        p3.innerText = "🔄 Dibuka Ulang";
        p3.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 w-fit";
    } else if (statusSesiUser.sesi3Done) {
        p3.innerText = "✅ Selesai";
        p3.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 w-fit";
    } else if ((statusSesiUser.sesi2Done && statusSesiUser.verifikasiSesi3) || isFullAccessAccount(akunSedangLogin)) {
        p3.innerText = "🔓 Terbuka";
        p3.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-white text-[#008767] border border-emerald-200 w-fit";
    } else if (statusSesiUser.sesi2Done && !statusSesiUser.verifikasiSesi3) {
        p3.innerText = "⏳ Tunggu ACC";
        p3.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 w-fit";
    } else {
        p3.innerText = "🔒 Terkunci";
        p3.className = "text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-white text-slate-600 border border-emerald-100 w-fit";
    }

    if (!statusSesiUser.sesi1Done || statusSesiUser.reopenSesi1) {
        pilihModeSesi(1, true);
    } else if (!statusSesiUser.sesi2Done || statusSesiUser.reopenSesi2) {
        pilihModeSesi(2, true);
    } else {
        pilihModeSesi(3, true);
    }
}

function pilihModeSesi(sesi, dariOtomatis = false) {
    const isFullAccess = isFullAccessAccount(akunSedangLogin);

    if (!isFullAccess && !dariOtomatis) {
        if (sesi === 1 && statusSesiUser.sesi1Done && !statusSesiUser.reopenSesi1) {
            alert('Sesi 1 sudah selesai dan dikunci. Silakan refresh Chrome jika status sudah berubah.');
            return;
        }
        if (sesi === 2) {
            if (!statusSesiUser.sesi1Done) {
                alert('🔒 Sesi 2 masih terkunci! Kamu wajib menyelesaikan Sesi 1 terlebih dahulu.');
                return;
            }
            if (statusSesiUser.sesi2Done && !statusSesiUser.reopenSesi2) {
                alert('Sesi 2 sudah selesai dan dikunci. Silakan refresh Chrome jika status sudah berubah.');
                return;
            }
            if (!statusSesiUser.verifikasiSesi2 && !statusSesiUser.reopenSesi2) {
                alert('⏳ Sesi 2 sedang menunggu dibuka oleh peneliti. Silakan refresh halaman Chrome.');
                return;
            }
        }
        if (sesi === 3) {
            if (!statusSesiUser.sesi2Done) {
                alert('🔒 Sesi 3 masih terkunci! Kamu wajib menyelesaikan Sesi 1 dan Sesi 2 terlebih dahulu.');
                return;
            }
            if (statusSesiUser.sesi3Done && !statusSesiUser.reopenSesi3) {
                alert('Seluruh 3 sesi refleksi sudah selesai dikerjakan dan tersimpan!');
                return;
            }
            if (!statusSesiUser.verifikasiSesi3 && !statusSesiUser.reopenSesi3) {
                alert('⏳ Sesi 3 sedang menunggu dibuka oleh peneliti. Silakan refresh halaman Chrome.');
                return;
            }
        }
    }

    modeSesiAktif = sesi;
    const c1 = document.getElementById('card-sesi-1');
    const c2 = document.getElementById('card-sesi-2');
    const c3 = document.getElementById('card-sesi-3');
    const btnAction = document.getElementById('btn-home-action');
    const infoBox = document.getElementById('info-status-sesi');

    const normalClass = "p-2 sm:p-3.5 rounded-xl sm:rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-1.5 sm:space-y-2 border-emerald-100 bg-emerald-50/40 opacity-85";
    const activeClass = "p-2 sm:p-3.5 rounded-xl sm:rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-1.5 sm:space-y-2 border-[#008767] bg-gradient-to-br from-emerald-50 to-[#5ac8a5]/20 shadow-sm";

    c1.className = sesi === 1 ? activeClass : normalClass;
    c2.className = sesi === 2 ? activeClass : normalClass;
    c3.className = sesi === 3 ? activeClass : normalClass;

    if (sesi === 1) {
        if (statusSesiUser.sesi1Done && statusSesiUser.reopenSesi1) {
            btnAction.innerHTML = "🔄 Buka Kembali Sesi 1: Indra dan Gerak Tubuh &rarr;";
            infoBox.innerHTML = "🔄 <b>Sesi 1 Dibuka Kembali:</b> Kamu dapat memperbarui jawaban refleksi Sesi 1.";
        } else if (statusSesiUser.sesi1Done) {
            btnAction.innerHTML = "✅ Sesi 1 Sudah Selesai Dikerjakan";
            infoBox.innerHTML = "✅ <b>Sesi 1 Selesai:</b> Silakan pilih kartu Sesi 2 untuk melanjutkan.";
        } else {
            btnAction.innerHTML = "Mulai Sesi 1: Indra dan Gerak Tubuh &rarr;";
            infoBox.innerHTML = "📌 <b>Sesi 1 (Indra dan Gerak Tubuh):</b> Tuliskan kemampuan indra dan gerak tubuhmu serta mengapa kemampuan tersebut penting bagimu.";
        }
    } else if (sesi === 2) {
        if (statusSesiUser.sesi2Done && statusSesiUser.reopenSesi2) {
            btnAction.innerHTML = "🔄 Buka Kembali Sesi 2: Kerja di Dalam Tubuh &amp; Berkarya &rarr;";
            infoBox.innerHTML = "🔄 <b>Sesi 2 Dibuka Kembali:</b> Kamu dapat mengedit refleksi Sesi 2.";
        } else if (statusSesiUser.sesi2Done) {
            btnAction.innerHTML = "✅ Sesi 2 Sudah Selesai Dikerjakan";
            infoBox.innerHTML = "✅ <b>Sesi 2 Selesai:</b> Silakan pilih kartu Sesi 3 untuk melanjutkan.";
        } else if (!statusSesiUser.verifikasiSesi2 && !isFullAccess) {
            btnAction.innerHTML = "⏳ Menunggu Akses Sesi 2 (Refresh Chrome)";
            infoBox.innerHTML = "⏳ <b>Sesi 2 Belum Terbuka:</b> Silakan <b>refresh halaman Chrome</b> untuk menyinkronkan status.";
        } else {
            btnAction.innerHTML = "Mulai Sesi 2: Kerja di Dalam Tubuh dan Berkarya &rarr;";
            infoBox.innerHTML = "🌿 <b>Sesi 2 Terbuka:</b> Refleksikan kerja organ di dalam tubuhmu serta kemampuanmu dalam berkarya.";
        }
    } else if (sesi === 3) {
        if (statusSesiUser.sesi3Done && statusSesiUser.reopenSesi3) {
            btnAction.innerHTML = "🔄 Buka Kembali Sesi 3: Berkomunikasi &amp; Merawat Diri &rarr;";
            infoBox.innerHTML = "🔄 <b>Sesi 3 Dibuka Kembali:</b> Kamu dapat mengedit refleksi Sesi 3.";
        } else if (statusSesiUser.sesi3Done) {
            btnAction.innerHTML = "🎉 Seluruh 3 Sesi Selesai Dikerjakan";
            infoBox.innerHTML = "🎉 Seluruh rangkaian refleksi Sesi 1, Sesi 2, dan Sesi 3 sudah selesai.";
        } else if (!statusSesiUser.verifikasiSesi3 && !isFullAccess) {
            btnAction.innerHTML = "⏳ Menunggu Akses Sesi 3 (Refresh Chrome)";
            infoBox.innerHTML = "⏳ <b>Sesi 3 Belum Terbuka:</b> Silakan <b>refresh halaman Chrome</b> untuk menyinkronkan status.";
        } else {
            btnAction.innerHTML = "Mulai Sesi 3: Berkomunikasi dan Merawat Diri &rarr;";
            infoBox.innerHTML = "💜 <b>Sesi 3 Terbuka:</b> Refleksikan kemampuan tubuhmu dalam berkomunikasi dan merawat diri sehari-hari.";
        }
    }
}

function handleTombolUtamaBeranda() {
    const isFullAccess = isFullAccessAccount(akunSedangLogin);
    isiIdentitasLembarSesi();

    if (modeSesiAktif === 1) {
        if (statusSesiUser.sesi1Done && !statusSesiUser.reopenSesi1 && !isFullAccess) {
            alert('Kamu sudah menyelesaikan Sesi 1. Refresh Chrome jika status sudah berubah.');
            return;
        }
        if (statusSesiUser.reopenSesi1 || isFullAccess) {
            showView('view-sesi-1', 'Sesi 1: Indra & Gerak', 35);
        } else {
            document.getElementById('consent-check-wrapper').classList.remove('hidden');
            document.getElementById('btn-konfirmasi-consent').classList.remove('hidden');
            document.getElementById('modal-consent').classList.remove('hidden');
        }
    } else if (modeSesiAktif === 2) {
        if (!isFullAccess) {
            if (!statusSesiUser.sesi1Done) {
                alert('Selesaikan Sesi 1 terlebih dahulu.');
                return;
            }
            if (!statusSesiUser.verifikasiSesi2 && !statusSesiUser.reopenSesi2) {
                alert('⏳ Akses Sesi 2 belum terbuka. Silakan refresh halaman Chrome.');
                return;
            }
            if (statusSesiUser.sesi2Done && !statusSesiUser.reopenSesi2) {
                alert('Kamu sudah menyelesaikan Sesi 2. Refresh Chrome jika status sudah berubah.');
                return;
            }
        }
        bukaModalBreathingSesi2();
    } else if (modeSesiAktif === 3) {
        if (!isFullAccess) {
            if (!statusSesiUser.sesi2Done) {
                alert('Selesaikan Sesi 2 terlebih dahulu.');
                return;
            }
            if (!statusSesiUser.verifikasiSesi3 && !statusSesiUser.reopenSesi3) {
                alert('⏳ Akses Sesi 3 belum terbuka. Silakan refresh halaman Chrome.');
                return;
            }
            if (statusSesiUser.sesi3Done && !statusSesiUser.reopenSesi3) {
                alert('Seluruh 3 sesi refleksi sudah selesai!');
                return;
            }
        }
        showView('view-sesi-3', 'Sesi 3: Komunikasi & Rawat Diri', 90);
    }
}

function kembaliKeBerandaDanCek() {
    showView('view-home', 'Beranda Utama', 15);
    sinkronisasiProgresDariServer();
}

// =========================================================================
// 3. MODAL PETUNJUK, CONSENT, MINDFUL BREATHING & TATA LETAK HEADER
// =========================================================================
function perbaruiLayoutHeader(viewId) {
    const headerInner = document.getElementById('header-inner');
    const headerNavRow = document.getElementById('header-nav-row');
    const badgeStep = document.getElementById('badge-step');

    if (!headerInner || !headerNavRow || !badgeStep) return;

    if (viewId === 'view-login') {
        headerInner.className = "max-w-4xl mx-auto flex justify-between items-center gap-2.5 sm:gap-3";
        headerNavRow.className = "flex items-center justify-end flex-wrap gap-1.5 sm:gap-2";
        badgeStep.classList.remove('hidden');
        return;
    }

    // Mulai Beranda Utama s.d. sesi terakhir & Panel Peneliti:
    // 2 baris di layar HP dengan baris kedua rata tengah, logo + BodyVerse + tagline tetap di kiri
    headerInner.className = "max-w-4xl mx-auto flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 sm:gap-3";
    headerNavRow.className = "w-full sm:w-auto flex items-center justify-center sm:justify-end flex-wrap gap-1.5 sm:gap-2";

    // Sembunyikan badge pucat saat Panel Peneliti aktif agar hanya 1 tombol hijau gradasi
    if (viewId === 'view-admin') {
        badgeStep.classList.add('hidden');
    } else {
        badgeStep.classList.remove('hidden');
    }
}

function showView(viewId, badgeText, progressPercent) {
    if (viewId !== 'view-login' && !akunSedangLogin) {
        viewId = 'view-login';
        badgeText = 'Akses Terkunci';
    }
    allViews.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('page-transition');
        }
    });
    const target = document.getElementById(viewId);
    if (target) {
        target.classList.remove('hidden');
        void target.offsetWidth;
        target.classList.add('page-transition');
    }

    document.getElementById('badge-step').innerText = badgeText;
    perbaruiLayoutHeader(viewId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bukaModalPetunjuk() {
    document.getElementById('modal-petunjuk').classList.remove('hidden');
}

function tutupModalPetunjuk() {
    document.getElementById('modal-petunjuk').classList.add('hidden');
}

function bukaModalInfoSaja() {
    document.getElementById('consent-check-wrapper').classList.add('hidden');
    document.getElementById('btn-konfirmasi-consent').classList.add('hidden');
    document.getElementById('modal-consent').classList.remove('hidden');
}

function tutupModalConsent() {
    document.getElementById('modal-consent').classList.add('hidden');
    document.getElementById('consent-check-wrapper').classList.remove('hidden');
    document.getElementById('btn-konfirmasi-consent').classList.remove('hidden');
}

function konfirmasiConsentDanMulaiSesi1() {
    if (!document.getElementById('consent-check').checked) {
        alert('Silakan centang kotak persetujuan responden terlebih dahulu.');
        return;
    }
    tutupModalConsent();
    showView('view-sesi-1', 'Sesi 1: Indra & Gerak', 35);
}

function bukaModalBreathingSesi2() {
    const modal = document.getElementById('modal-breathing');
    const label = document.getElementById('breath-instruction');
    modal.classList.remove('hidden');
    label.innerText = "Tarik Napas...";

    if (breathInterval) clearInterval(breathInterval);
    let fase = 0;
    breathInterval = setInterval(() => {
        fase = (fase + 1) % 2;
        label.innerText = fase === 0 ? "Tarik Napas..." : "Hembuskan...";
    }, 3000);
}

function lanjutKeSesi2SetelahNapas() {
    if (breathInterval) clearInterval(breathInterval);
    document.getElementById('modal-breathing').classList.add('hidden');
    showView('view-sesi-2', 'Sesi 2: Kerja & Karya', 65);
}

// =========================================================================
// 4. SIMPAN LEMBAR REFLEKSI SESI 1, SESI 2, SESI 3 & SURAT UNTUK TUBUH SAYA
// =========================================================================
async function submitRefleksiSesi1() {
    const indraBisa = document.getElementById('s1-indra-bisa').value.trim();
    const gerakBisa = document.getElementById('s1-gerak-bisa').value.trim();
    const indraPenting = document.getElementById('s1-indra-penting').value.trim();
    const gerakPenting = document.getElementById('s1-gerak-penting').value.trim();

    if (!indraBisa || !gerakBisa || !indraPenting || !gerakPenting) {
        alert('Mohon lengkapi seluruh kolom refleksi Indra dan Gerak Tubuh sebelum menyimpan.');
        return;
    }

    const btn = document.getElementById('btn-submit-sesi1');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Menyiapkan pengiriman Sesi 1...';

    const kodeUser = (akunSedangLogin.kode || akunSedangLogin.username || '').toUpperCase();
    const waktuStr = new Date().toLocaleString('id-ID');

    const payload = {
        tipeSesi: "SIMPAN_SESI_1",
        tanggal: waktuStr,
        kode: kodeUser,
        username: kodeUser,
        namaResponden: akunSedangLogin.nama,
        usia: akunSedangLogin.usia,
        jenisKelamin: akunSedangLogin.jk,
        durasiSosmed: akunSedangLogin.durasi,
        isDemo: Boolean(akunSedangLogin.isDemo),
        s1_indra_bisa: indraBisa,
        s1_gerak_bisa: gerakBisa,
        s1_indra_penting: indraPenting,
        s1_gerak_penting: gerakPenting
    };

    try {
        if (!akunSedangLogin.isDemo) {
            await jedaAcak(300, 1800);
            btn.innerText = 'Menyimpan Refleksi Sesi 1...';
            await fetchSheetDenganRetry(payload);
        }
    } catch (e) {}

    statusSesiUser.sesi1Done = true;
    statusSesiUser.reopenSesi1 = false;
    if (!statusSesiUser.savedData) statusSesiUser.savedData = {};
    statusSesiUser.savedData.waktu1 = waktuStr;
    statusSesiUser.savedData.s1IndraBisa = indraBisa;
    statusSesiUser.savedData.s1GerakBisa = gerakBisa;
    statusSesiUser.savedData.s1IndraPenting = indraPenting;
    statusSesiUser.savedData.s1GerakPenting = gerakPenting;
    localStorage.setItem(`bv_prog_${kodeUser}`, JSON.stringify(statusSesiUser));

    btn.disabled = false;
    btn.innerText = 'Simpan Refleksi Sesi 1 ✓';
    document.getElementById('done-sesi1-nama').innerText = `${akunSedangLogin.nama} (${kodeUser})`;
    showView('view-sesi1-done', 'Selesai Sesi 1', 100);
}

async function submitRefleksiSesi2() {
    const kerjaBisa = document.getElementById('s2-kerja-bisa').value.trim();
    const karyaBisa = document.getElementById('s2-karya-bisa').value.trim();
    const kerjaPenting = document.getElementById('s2-kerja-penting').value.trim();
    const karyaPenting = document.getElementById('s2-karya-penting').value.trim();

    if (!kerjaBisa || !karyaBisa || !kerjaPenting || !karyaPenting) {
        alert('Mohon lengkapi seluruh kolom refleksi Kerja di Dalam Tubuh dan Berkarya sebelum menyimpan.');
        return;
    }

    const btn = document.getElementById('btn-submit-sesi2');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Menyiapkan pengiriman Sesi 2...';

    const kodeUser = (akunSedangLogin.kode || akunSedangLogin.username || '').toUpperCase();
    const waktuStr = new Date().toLocaleString('id-ID');

    const payload = {
        tipeSesi: "SIMPAN_SESI_2",
        tanggal: waktuStr,
        kode: kodeUser,
        username: kodeUser,
        namaResponden: akunSedangLogin.nama,
        isDemo: Boolean(akunSedangLogin.isDemo),
        s2_kerja_bisa: kerjaBisa,
        s2_karya_bisa: karyaBisa,
        s2_kerja_penting: kerjaPenting,
        s2_karya_penting: karyaPenting
    };

    try {
        if (!akunSedangLogin.isDemo) {
            await jedaAcak(300, 1800);
            btn.innerText = 'Menyimpan Refleksi Sesi 2...';
            await fetchSheetDenganRetry(payload);
        }
    } catch (e) {}

    statusSesiUser.sesi2Done = true;
    statusSesiUser.reopenSesi2 = false;
    if (!statusSesiUser.savedData) statusSesiUser.savedData = {};
    statusSesiUser.savedData.waktu2 = waktuStr;
    statusSesiUser.savedData.s2KerjaBisa = kerjaBisa;
    statusSesiUser.savedData.s2KaryaBisa = karyaBisa;
    statusSesiUser.savedData.s2KerjaPenting = kerjaPenting;
    statusSesiUser.savedData.s2KaryaPenting = karyaPenting;
    localStorage.setItem(`bv_prog_${kodeUser}`, JSON.stringify(statusSesiUser));

    btn.disabled = false;
    btn.innerText = 'Simpan Refleksi Sesi 2 ✓';
    showView('view-sesi2-done', 'Selesai Sesi 2', 100);
}

async function submitRefleksiSesi3() {
    const komBisa = document.getElementById('s3-komunikasi-bisa').value.trim();
    const rawatBisa = document.getElementById('s3-rawat-bisa').value.trim();
    const komPenting = document.getElementById('s3-komunikasi-penting').value.trim();
    const rawatPenting = document.getElementById('s3-rawat-penting').value.trim();

    if (!komBisa || !rawatBisa || !komPenting || !rawatPenting) {
        alert('Mohon lengkapi seluruh kolom refleksi Berkomunikasi dan Merawat Diri sebelum menyimpan.');
        return;
    }

    const btn = document.getElementById('btn-submit-sesi3');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Menyiapkan pengiriman Sesi 3...';

    const kodeUser = (akunSedangLogin.kode || akunSedangLogin.username || '').toUpperCase();
    const waktuStr = new Date().toLocaleString('id-ID');

    const payload = {
        tipeSesi: "SIMPAN_SESI_3",
        tanggal: waktuStr,
        kode: kodeUser,
        username: kodeUser,
        namaResponden: akunSedangLogin.nama,
        isDemo: Boolean(akunSedangLogin.isDemo),
        s3_komunikasi_bisa: komBisa,
        s3_rawat_bisa: rawatBisa,
        s3_komunikasi_penting: komPenting,
        s3_rawat_penting: rawatPenting
    };

    try {
        if (!akunSedangLogin.isDemo) {
            await jedaAcak(300, 1800);
            btn.innerText = 'Menyimpan Refleksi Sesi 3...';
            await fetchSheetDenganRetry(payload);
        }
    } catch (e) {}

    statusSesiUser.sesi3Done = true;
    statusSesiUser.reopenSesi3 = false;
    if (!statusSesiUser.savedData) statusSesiUser.savedData = {};
    statusSesiUser.savedData.waktu3 = waktuStr;
    statusSesiUser.savedData.s3KomunikasiBisa = komBisa;
    statusSesiUser.savedData.s3RawatBisa = rawatBisa;
    statusSesiUser.savedData.s3KomunikasiPenting = komPenting;
    statusSesiUser.savedData.s3RawatPenting = rawatPenting;
    localStorage.setItem(`bv_prog_${kodeUser}`, JSON.stringify(statusSesiUser));

    btn.disabled = false;
    btn.innerText = 'Simpan Refleksi Sesi 3 →';

    // Lanjut ke halaman Surat untuk Tubuh Saya sebelum selesai
    showView('view-surat-tubuh', 'Surat untuk Tubuh Saya', 95);
}

async function submitSuratUntukTubuh() {
    const suratEl = document.getElementById('surat-tubuh-input');
    const isiSurat = suratEl ? suratEl.value.trim() : '';

    if (!isiSurat) {
        alert('Mohon tuliskan pesan atau ucapan terima kasih untuk tubuhmu terlebih dahulu sebelum melanjutkan.');
        if (suratEl) suratEl.focus();
        return;
    }

    const btn = document.getElementById('btn-submit-surat-tubuh');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.innerText = 'Mengirim Surat untuk Tubuh Saya...';

    const kodeUser = (akunSedangLogin.kode || akunSedangLogin.username || '').toUpperCase();
    const waktuStr = new Date().toLocaleString('id-ID');

    const payload = {
        tipeSesi: "SIMPAN_SURAT_TUBUH",
        tanggal: waktuStr,
        kode: kodeUser,
        username: kodeUser,
        namaResponden: akunSedangLogin.nama,
        isDemo: Boolean(akunSedangLogin.isDemo),
        surat_tubuh: isiSurat
    };

    try {
        if (!akunSedangLogin.isDemo) {
            await jedaAcak(250, 1400);
            await fetchSheetDenganRetry(payload);
        }
    } catch (e) {}

    if (!statusSesiUser.savedData) statusSesiUser.savedData = {};
    statusSesiUser.savedData.suratTubuh = isiSurat;
    localStorage.setItem(`bv_prog_${kodeUser}`, JSON.stringify(statusSesiUser));

    btn.disabled = false;
    btn.innerText = 'Kirim Surat & Selesaikan Refleksi ✓';
    showView('view-sesi3-done', 'Seluruh Sesi Selesai', 100);
}

// =========================================================================
// 5. DASHBOARD ADMIN PENELITI (SINKRON VIA REFRESH CHROME)
// =========================================================================
function bukaDashboardAdmin() {
    showView('view-admin', 'Panel Peneliti', 100);
    muatDataDashboardAdmin();
}

async function muatDataDashboardAdmin() {
    const tbody = document.getElementById('admin-table-body');
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Refresh Chrome untuk menyinkronkan data.</td></tr>`;

    try {
        await jedaAcak(150, 900);
        const result = await fetchSheetDenganRetry({ tipeSesi: "ADMIN_GET_ALL" });

        if (result.status === "success" && Array.isArray(result.data)) {
            adminRespondenList = result.data;
            renderTabelAdmin(adminRespondenList);
        } else {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-500">Refresh Chrome untuk menyinkronkan data.</td></tr>`;
        }
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-500">Refresh Chrome untuk menyinkronkan data.</td></tr>`;
    }
}

function renderTabelAdmin(list) {
    const tbody = document.getElementById('admin-table-body');
    document.getElementById('stat-total').innerText = list.length;
    document.getElementById('stat-s1').innerText = list.filter(x => x.sesi1Done).length;
    document.getElementById('stat-s2').innerText = list.filter(x => x.sesi2Done).length;
    document.getElementById('stat-s3').innerText = list.filter(x => x.sesi3Done).length;

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Refresh Chrome untuk menyinkronkan data.</td></tr>`;
        return;
    }

    tbody.innerHTML = list.map((item, idx) => {
        const kodeResp = (item.kode || item.username || '-').toUpperCase();

        let colS1 = `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400">Belum</span>`;
        if (item.sesi1Done) {
            const btnReopen1 = item.reopenSesi1
                ? `<button onclick="toggleBukaUlangSesi(${idx}, 1, 'KUNCI_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">🔓 Dibuka (Kunci)</button>`
                : `<button onclick="toggleBukaUlangSesi(${idx}, 1, 'BUKA_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-800 text-[10px] font-bold transition-all">🔄 Buka Ulang</button>`;
            colS1 = `
                <div>
                    <span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">✅ Selesai</span>
                    ${btnReopen1}
                </div>
            `;
        }

        const btnVerif2 = item.verifikasiSesi2
            ? `<button onclick="verifikasiSatuResponden(${idx}, 2, 'BATAL')" class="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-rose-100 text-emerald-800 hover:text-rose-700 font-bold transition-all">🔓 Terbuka</button>`
            : `<button onclick="verifikasiSatuResponden(${idx}, 2, 'SETUJUI')" class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold shadow-sm transition-all">🔒 Buka Sesi 2</button>`;

        let colS2 = `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400">Belum</span>`;
        if (item.sesi2Done) {
            const btnReopen2 = item.reopenSesi2
                ? `<button onclick="toggleBukaUlangSesi(${idx}, 2, 'KUNCI_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">🔓 Dibuka (Kunci)</button>`
                : `<button onclick="toggleBukaUlangSesi(${idx}, 2, 'BUKA_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-800 text-[10px] font-bold transition-all">🔄 Buka Ulang</button>`;
            colS2 = `
                <div>
                    <span class="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-bold">✅ Selesai</span>
                    ${btnReopen2}
                </div>
            `;
        }

        const btnVerif3 = item.verifikasiSesi3
            ? `<button onclick="verifikasiSatuResponden(${idx}, 3, 'BATAL')" class="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-rose-100 text-emerald-800 hover:text-rose-700 font-bold transition-all">🔓 Terbuka</button>`
            : `<button onclick="verifikasiSatuResponden(${idx}, 3, 'SETUJUI')" class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold shadow-sm transition-all">🔒 Buka Sesi 3</button>`;

        let colS3 = `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400">Belum</span>`;
        if (item.sesi3Done) {
            const btnReopen3 = item.reopenSesi3
                ? `<button onclick="toggleBukaUlangSesi(${idx}, 3, 'KUNCI_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">🔓 Dibuka (Kunci)</button>`
                : `<button onclick="toggleBukaUlangSesi(${idx}, 3, 'BUKA_ULANG')" class="mt-1.5 block mx-auto px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-800 text-[10px] font-bold transition-all">🔄 Buka Ulang</button>`;
            colS3 = `
                <div>
                    <span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold">✅ Selesai</span>
                    ${btnReopen3}
                </div>
            `;
        }

        return `
            <tr class="hover:bg-slate-50/80 align-top">
                <td class="p-3 space-y-1.5">
                    <div>
                        <span class="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-extrabold text-[10px] mb-0.5">${kodeResp}</span>
                        <span class="font-extrabold text-slate-900 block text-xs sm:text-sm">${item.nama}</span>
                        <span class="text-[11px] text-slate-400 block">${item.usia} thn (${item.jk}) &bull; Sosmed: ${item.durasi || '-'}</span>
                    </div>
                    <button type="button" onclick="bukaModalRangkumanAdmin(${idx})" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-[#008767] text-white font-bold text-[11px] shadow-sm transition-all">
                        👁️ Lihat Refleksi
                    </button>
                </td>
                <td class="p-3 text-center">${colS1}</td>
                <td class="p-3 text-center">${btnVerif2}</td>
                <td class="p-3 text-center">${colS2}</td>
                <td class="p-3 text-center">${btnVerif3}</td>
                <td class="p-3 text-center">${colS3}</td>
            </tr>
        `;
    }).join('');
}

function bukaModalRangkumanAdmin(idx) {
    const item = adminRespondenList[idx];
    if (!item) return;

    const kodeResp = (item.kode || item.username || '-').toUpperCase();
    document.getElementById('adm-sum-nama').innerText = `${item.nama} (${kodeResp})`;
    document.getElementById('adm-sum-meta').innerText = `Usia ${item.usia} Tahun (${item.jk}) • Sosmed: ${item.durasi || '-'}`;

    document.getElementById('adm-sum-waktu1').innerText = item.waktu1 || (item.sesi1Done ? 'Selesai' : 'Belum diisi');
    document.getElementById('adm-sum-s1-indra-bisa').innerText = item.s1IndraBisa || '-';
    document.getElementById('adm-sum-s1-indra-penting').innerText = item.s1IndraPenting || '-';
    document.getElementById('adm-sum-s1-gerak-bisa').innerText = item.s1GerakBisa || '-';
    document.getElementById('adm-sum-s1-gerak-penting').innerText = item.s1GerakPenting || '-';

    document.getElementById('adm-sum-waktu2').innerText = item.waktu2 || (item.sesi2Done ? 'Selesai' : 'Belum diisi');
    document.getElementById('adm-sum-s2-kerja-bisa').innerText = item.s2KerjaBisa || '-';
    document.getElementById('adm-sum-s2-kerja-penting').innerText = item.s2KerjaPenting || '-';
    document.getElementById('adm-sum-s2-karya-bisa').innerText = item.s2KaryaBisa || '-';
    document.getElementById('adm-sum-s2-karya-penting').innerText = item.s2KaryaPenting || '-';

    document.getElementById('adm-sum-waktu3').innerText = item.waktu3 || (item.sesi3Done ? 'Selesai' : 'Belum diisi');
    document.getElementById('adm-sum-s3-komunikasi-bisa').innerText = item.s3KomunikasiBisa || '-';
    document.getElementById('adm-sum-s3-komunikasi-penting').innerText = item.s3KomunikasiPenting || '-';
    document.getElementById('adm-sum-s3-rawat-bisa').innerText = item.s3RawatBisa || '-';
    document.getElementById('adm-sum-s3-rawat-penting').innerText = item.s3RawatPenting || '-';

    const elSurat = document.getElementById('adm-sum-surat-tubuh');
    if (elSurat) elSurat.innerText = item.suratTubuh || '-';

    document.getElementById('modal-admin-summary').classList.remove('hidden');
}

function tutupModalRangkumanAdmin() {
    document.getElementById('modal-admin-summary').classList.add('hidden');
}

async function verifikasiSatuResponden(idx, targetSesi, aksi) {
    const item = adminRespondenList[idx];
    if (!item) return;
    const kodeResp = (item.kode || item.username || '').toUpperCase();
    try {
        await fetchSheetDenganRetry({
            tipeSesi: "ADMIN_VERIFIKASI",
            mode: "SINGLE",
            kode: kodeResp,
            username: kodeResp,
            namaResponden: item.nama,
            targetSesi: targetSesi,
            aksi: aksi
        });
        muatDataDashboardAdmin();
    } catch (e) {
        alert('Refresh Chrome untuk menyinkronkan data.');
    }
}

async function toggleBukaUlangSesi(idx, targetSesi, aksi) {
    const item = adminRespondenList[idx];
    if (!item) return;
    const kodeResp = (item.kode || item.username || '').toUpperCase();
    try {
        await fetchSheetDenganRetry({
            tipeSesi: "ADMIN_VERIFIKASI",
            mode: "REOPEN_SINGLE",
            kode: kodeResp,
            username: kodeResp,
            namaResponden: item.nama,
            targetSesi: targetSesi,
            aksi: aksi
        });
        muatDataDashboardAdmin();
    } catch (e) {
        alert('Refresh Chrome untuk menyinkronkan data.');
    }
}

async function verifikasiMassalAdmin(targetSesi) {
    if (!confirm(`Buka akses Sesi ${targetSesi} untuk semua siswa yang sudah menyelesaikan Sesi ${targetSesi - 1}?`)) return;
    try {
        await fetchSheetDenganRetry({
            tipeSesi: "ADMIN_VERIFIKASI",
            mode: "ALL",
            targetSesi: targetSesi
        });
        muatDataDashboardAdmin();
    } catch (e) {
        alert('Refresh Chrome untuk menyinkronkan data.');
    }
}

async function bukaSemuaSesiLanjutanMassal() {
    if (!confirm('Buka otomatis Sesi 2 (bagi yang selesai Sesi 1) dan Sesi 3 (bagi yang selesai Sesi 2) untuk seluruh kelas sekaligus?')) return;
    try {
        await fetchSheetDenganRetry({
            tipeSesi: "ADMIN_VERIFIKASI",
            mode: "ALL_NEXT"
        });
        muatDataDashboardAdmin();
    } catch (e) {
        alert('Refresh Chrome untuk menyinkronkan data.');
    }
}

async function bukaUlangSemuaSesiSelesaiMassal(buka) {
    const pesan = buka
        ? 'Buka kembali semua sesi yang sudah selesai (Sesi 1, 2, dan 3) agar siswa dapat masuk kembali?'
        : 'Kunci kembali semua sesi yang sudah selesai?';
    if (!confirm(pesan)) return;

    try {
        await fetchSheetDenganRetry({
            tipeSesi: "ADMIN_VERIFIKASI",
            mode: buka ? "REOPEN_ALL_DONE" : "LOCK_ALL_DONE"
        });
        muatDataDashboardAdmin();
    } catch (e) {
        alert('Refresh Chrome untuk menyinkronkan data.');
    }
}