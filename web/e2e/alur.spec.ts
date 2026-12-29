import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

// Alur lengkap SI-NIFA di database sungguhan: KRS -> laporan kunjungan bertanda bahaya
// -> Red Alert & tab detail -> tindak lanjut. Data uji diberi akhiran "(UJI E2E)".

const NAMA = `Uji E2E ${Date.now().toString().slice(-6)} (UJI E2E)`;
const NIK = `3578${Date.now().toString().slice(-12)}`;
const NAMA_BIKOR = `Uji Bikor ${Date.now().toString().slice(-6)} (UJI E2E)`;
const NIK_BIKOR = `3577${Date.now().toString().slice(-12)}`;

async function masuk(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator('input[name="password"]').fill(process.env.AKUN_UJI_PASSWORD!);
  const mulai = Date.now();
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return Date.now() - mulai;
}

// Isian searchable (PilihCari): fokus, ketik untuk menyaring, klik opsi yang cocok.
async function pilihCari(page: Page, label: string, teks: string) {
  const isian = page.getByLabel(label);
  await isian.click();
  await isian.fill(teks);
  await page.locator('[role="option"]', { hasText: teks }).first().click();
}

async function migrasiAktorTersedia() {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { error } = await admin.rpc("aktor_admin_unik");
  return !(error?.code === "PGRST202" || /Could not find the function/i.test(error?.message ?? ""));
}

// Template WA yang sudah masuk antrean untuk pasien uji (diisi di latar belakang lewat after()).
async function templateWa(nama = NAMA) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await db.from("log_notifikasi_wa").select("template_id, tr_discharge!inner(nama_ibu)").eq("tr_discharge.nama_ibu", nama);
  return (data ?? []).map((r) => r.template_id).sort();
}

// ID discharge pasien uji berdasarkan nama, untuk membuka halaman detailnya langsung.
async function idPasien(nama: string) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await db.from("tr_discharge").select("id").eq("nama_ibu", nama).single();
  return data!.id as string;
}

// Waktu navigasi sampai konten utama tampil, untuk memantau kecepatan.
async function ukur(page: Page, aksi: () => Promise<unknown>, siap: () => Promise<unknown>) {
  const mulai = Date.now();
  await aksi();
  await siap();
  return Date.now() - mulai;
}

test.describe.configure({ mode: "serial" });

test("beranda tampil dengan jendela aplikasi, tanpa scroll horizontal @ponsel", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("48 jam");
  await expect(page.getByText("Selamat pagi, Siti Mariyam").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dari pintu rumah sakit sampai pintu rumah ibu" })).toBeAttached();
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih).toBeLessThanOrEqual(0);
});

test("login dengan kata sandi salah menampilkan pesan", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("dinkes@uji.test");
  await page.locator('input[name="password"]').fill("salah-sengaja");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByText("Email atau kata sandi tidak cocok")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("dinkes@uji.test");
});

test("login akun tidak ada menampilkan pesan tanpa menghapus email", async ({ page }) => {
  const email = `tidak-ada-${Date.now()}@uji.test`;
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator('input[name="password"]').fill("salah-sengaja");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByText("Akun tidak ditemukan")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("login akun nonaktif ditolak dengan pesan", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const email = `nonaktif-${Date.now()}@uji.test`;
  const { data: auth, error } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
  if (error || !auth.user) throw new Error(error?.message ?? "Gagal membuat akun nonaktif uji");
  const { data: rs } = await admin.from("m_rumah_sakit").select("id").limit(1).single();
  try {
    await admin.from("users").insert({
      id: auth.user.id,
      nama_lengkap: "Akun Nonaktif (UJI E2E)",
      email,
      no_whatsapp: "+6281100000099",
      role: "BIDAN_RS",
      rumah_sakit_id: rs!.id,
      is_active: false,
    });
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.locator('input[name="password"]').fill(process.env.AKUN_UJI_PASSWORD!);
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByText("Akun nonaktif")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  } finally {
    await admin.from("users").delete().eq("id", auth.user.id);
    await admin.auth.admin.deleteUser(auth.user.id);
  }
});

test("login gagal sementara menampilkan pesan galat tanpa menghapus email", async ({ page }) => {
  const email = "bidan@uji.test";
  await page.goto(`/login?gagal=galat&email=${encodeURIComponent(email)}`);
  await expect(page.getByText("Login gagal sementara")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("Bidan RS memulangkan pasien", async ({ page }) => {
  const msLogin = await masuk(page, "bidan.rs@uji.test");
  await expect(page).toHaveURL(/\/krs$/);
  console.log(`  login Bidan RS -> /krs: ${msLogin} ms`);

  await page.getByLabel("NIK").fill(NIK);
  await page.getByLabel("Nama lengkap ibu").fill(NAMA);
  await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-1111");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await pilihCari(page, "Kelurahan", "Gundih");
  await page.getByLabel("Alamat lengkap").fill("Jl. Uji Coba No. 1");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal hari ke-2");
  await page.getByLabel("Diagnosis perawatan").fill("Perawatan luka perineum");
  await page.getByLabel("Anjuran perawatan di rumah").fill("Jaga kebersihan luka");
  await page.getByRole("button", { name: "Lanjut" }).click();
  const minggu = new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10);
  await page.getByLabel("Tanggal kontrol ulang").fill(minggu);
  const ringkasan = page.locator("dl").filter({ hasText: "Puskesmas pembina" });
  await expect(ringkasan).toContainText("Kecamatan");
  await expect(ringkasan).toContainText("Bubutan");
  await expect(ringkasan).toContainText("Kelurahan");
  await expect(ringkasan).toContainText("Gundih");
  await expect(ringkasan).toContainText("Puskesmas pembina");
  await expect(ringkasan).toContainText("Puskesmas Gundih");
  await expect(ringkasan).toContainText("Bidan Kelurahan Gundih");

  const ms = await ukur(
    page,
    () => page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click(),
    () => expect(page.getByText("Pasien sudah dipulangkan")).toBeVisible(),
  );
  console.log(`  simpan KRS: ${ms} ms`);
  await expect(page.getByText("Batas kunjungan rumah")).toBeVisible();
  await expect.poll(() => templateWa()).toEqual(["WA-ASSIGN-01", "WA-ASSIGN-01", "WA-ASSIGN-01", "WA-EDU-PASIEN"]);
});

test("Ekspansi Kalijudan: tiga kelurahan aktif dan KRS Dukuh Sutorejo dirutekan ke Puskesmas Kalijudan", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const namaKelurahan = ["Dukuh Sutorejo", "Kalijudan", "Kalisari"];
  const { data: pkm, error: ePkm } = await admin.from("m_puskesmas").select("id").eq("nama_puskesmas", "Puskesmas Kalijudan").single();
  expect(ePkm).toBeNull();
  const { data: kelurahan } = await admin.from("m_kelurahan").select("id, nama_kelurahan, aktif, puskesmas_id").in("nama_kelurahan", namaKelurahan);
  expect(kelurahan).toHaveLength(3);
  for (const nama of namaKelurahan) {
    const k = kelurahan!.find((x) => x.nama_kelurahan === nama);
    expect(k?.aktif).toBe(true);
    expect(k?.puskesmas_id).toBe(pkm!.id);
  }
  const kelDukuh = kelurahan!.find((x) => x.nama_kelurahan === "Dukuh Sutorejo")!;
  const email = `bidan.kalijudan-${Date.now()}@uji.test`;
  const { data: auth } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
  const nama = `Uji Ekspansi Kalijudan ${Date.now().toString().slice(-6)} (UJI E2E)`;
  const nik = `3594${Date.now().toString().slice(-12)}`;
  try {
    await admin.from("users").insert({
      id: auth!.user!.id, email, nama_lengkap: "Bidan Dukuh Sutorejo (UJI E2E)",
      no_whatsapp: `+6281200099${String(Date.now()).slice(-3)}`, role: "BIDAN_KELURAHAN", kelurahan_id: kelDukuh.id,
    });
    await masuk(page, "bidan.rs@uji.test");
    await page.getByLabel("NIK").fill(nik);
    await page.getByLabel("Nama lengkap ibu").fill(nama);
    await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-5558");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await pilihCari(page, "Kelurahan", "Dukuh Sutorejo");
    await page.getByLabel("Alamat lengkap").fill("Jl. Uji Ekspansi Kalijudan");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal hari ke-2");
    await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
    await page.getByLabel("Anjuran perawatan di rumah").fill("Istirahat cukup");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));
    const ringkasan = page.locator("dl").filter({ hasText: "Puskesmas pembina" });
    await expect(ringkasan).toContainText("Puskesmas Kalijudan");
    await expect(ringkasan).toContainText("Bidan Dukuh Sutorejo (UJI E2E)");
    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    await expect(page.getByText("Pasien sudah dipulangkan")).toBeVisible();
    const { data: d } = await admin.from("tr_discharge").select("puskesmas_id, bidan_kelurahan_id").eq("nama_ibu", nama).single();
    expect(d?.puskesmas_id).toBe(pkm!.id);
    expect(d?.bidan_kelurahan_id).toBe(auth!.user!.id);
  } finally {
    const { data: d } = await admin.from("tr_discharge").select("id").eq("nama_ibu", nama).maybeSingle();
    if (d) await admin.from("log_notifikasi_wa").delete().eq("discharge_id", d.id);
    await admin.from("tr_discharge").delete().eq("nama_ibu", nama);
    await admin.from("users").delete().eq("id", auth!.user!.id);
    await admin.auth.admin.deleteUser(auth!.user!.id);
  }
});

for (const { peran, email, arahan } of [
  { peran: "Bidan RS", email: "bidan.rs@uji.test", arahan: "Minta Kepala Puskesmas atau Bidan Koordinator" },
  { peran: "Bidan Koordinator", email: "bikor.gundih@uji.test", arahan: "gunakan “Ubah data ibu”" },
])
test(`NIK yang baru dipulangkan (${peran}): dialog mengarahkan ke ubah data, dan data terhapus tidak memicunya`, async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const nik = `3575${Date.now().toString().slice(-12)}`;
  const nama = `Uji NIK Sama ${nik.slice(-6)} (UJI E2E)`;
  const besok = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
  const { data: rs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  const { data: kel } = await admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single();
  const { data: lama, error } = await admin.from("tr_discharge").insert({
    nik, nama_ibu: nama, kelurahan_id: kel!.id, alamat_lengkap: "Jl. Alamat Salah", no_whatsapp_ibu: "+6281200005555",
    diagnosis_sebelum_pulang: "Post partum normal", diagnosis_perawatan: "Perawatan luka", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
    jadwal_kunjungan_ulang: besok, faskes_kunjungan_ulang: "PUSKESMAS", rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date().toISOString(),
  }).select("id").single();
  expect(error).toBeNull();
  try {
    await masuk(page, email);
    await page.goto("/krs");
    const lanjut = page.getByRole("button", { name: "Lanjut" });
    await page.getByLabel("NIK").fill(nik);
    await page.getByLabel("Nama lengkap ibu").fill(nama);
    await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-5555");
    await lanjut.click();
    await pilihCari(page, "Kelurahan", "Gundih");
    await page.getByLabel("Alamat lengkap").fill("Jl. Alamat Benar");
    await lanjut.click();
    await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal");
    await page.getByLabel("Diagnosis perawatan").fill("Perawatan luka");
    await page.getByLabel("Anjuran perawatan di rumah").fill("Jaga kebersihan luka");
    await lanjut.click();
    await page.getByLabel("Tanggal kontrol ulang").fill(besok);
    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Hanya ingin membetulkan data");
    await expect(dialog).toContainText(arahan);
    await page.getByRole("button", { name: "Periksa NIK lagi" }).click();
    await expect(dialog).toHaveCount(0);

    // Data lama dihapus: NIK yang sama tersimpan sebagai pemulangan biasa, bukan perawatan berulang.
    await admin.from("tr_discharge").update({ dihapus_pada: new Date().toISOString() }).eq("id", lama!.id);
    for (const n of [1, 2, 3]) {
      await expect(page.getByText(`Langkah ${n} dari 4`)).toBeVisible();
      await lanjut.click();
    }
    // Formulir sudah terisi penuh: "Lanjut" ke langkah terakhir tidak boleh langsung menyimpan.
    await page.waitForTimeout(1000);
    await expect(page.getByText("Langkah 4 dari 4")).toBeVisible();
    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    await expect(page.getByText(/Pasien sudah (dipulangkan|tercatat)/)).toBeVisible();
    const { data: baru } = await admin.from("tr_discharge").select("is_readmission").eq("nama_ibu", nama).is("dihapus_pada", null).single();
    expect(baru!.is_readmission).toBe(false);
  } finally {
    await admin.from("tr_discharge").delete().eq("nama_ibu", nama);
  }
});

test("Bidan RS melihat peringatan bila kelurahan belum punya bidan aktif", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: kel } = await admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Bubutan").single();
  const { data: bidanLama } = await admin
    .from("users")
    .select("id")
    .eq("role", "BIDAN_KELURAHAN")
    .eq("kelurahan_id", kel!.id)
    .eq("is_active", true);
  const idBidanLama = (bidanLama ?? []).map((b) => b.id);
  if (idBidanLama.length) await admin.from("users").update({ is_active: false }).in("id", idBidanLama);

  try {
    const nama = `Uji Tanpa Bidan ${Date.now().toString().slice(-6)} (UJI E2E)`;
    const nik = `3579${Date.now().toString().slice(-12)}`;
    await masuk(page, "bidan.rs@uji.test");
    await page.getByLabel("NIK").fill(nik);
    await page.getByLabel("Nama lengkap ibu").fill(nama);
    await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-5555");
    await page.getByRole("button", { name: "Lanjut" }).click();
    const isianKelurahan = page.getByLabel("Kelurahan");
    await isianKelurahan.click();
    await isianKelurahan.fill("Bubutan");
    await page.getByRole("option", { name: /^Bubutan\b/ }).click();
    await page.getByLabel("Alamat lengkap").fill("Jl. Uji Tanpa Bidan No. 5");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal hari ke-2");
    await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
    await page.getByLabel("Anjuran perawatan di rumah").fill("Istirahat cukup");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));

    const ringkasan = page.locator("dl").filter({ hasText: "Puskesmas pembina" });
    await expect(ringkasan).toContainText("Bubutan");
    await expect(ringkasan).toContainText("Puskesmas Gundih");
    await expect(page.getByText("Belum ada Bidan Kelurahan aktif di kelurahan ini")).toBeVisible();
    await expect(page.getByText(/Sistem akan menugaskan bidan kelurahan lain di puskesmas yang sama secara bergiliran:/)).toContainText("Bidan Kelurahan Gundih");

    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    await expect(page.getByText("Pasien sudah dipulangkan")).toBeVisible();
  } finally {
    if (idBidanLama.length) await admin.from("users").update({ is_active: true }).in("id", idBidanLama);
  }
});

test("Bidan RS melihat peringatan bila puskesmas belum punya bidan aktif", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: pkm } = await admin.from("m_puskesmas").select("id").eq("nama_puskesmas", "Puskesmas Gundih").single();
  const { data: kelPkm } = await admin.from("m_kelurahan").select("id").eq("puskesmas_id", pkm!.id);
  const idKel = (kelPkm ?? []).map((k) => k.id);
  const { data: bidanAktif } = await admin
    .from("users")
    .select("id")
    .eq("role", "BIDAN_KELURAHAN")
    .eq("is_active", true)
    .in("kelurahan_id", idKel);
  const idBidan = (bidanAktif ?? []).map((b) => b.id);
  if (idBidan.length) await admin.from("users").update({ is_active: false }).in("id", idBidan);

  const nama = `Uji Tanpa Bidan Puskesmas ${Date.now().toString().slice(-6)} (UJI E2E)`;
  const nik = `3592${Date.now().toString().slice(-12)}`;
  try {
    await masuk(page, "bidan.rs@uji.test");
    await page.getByLabel("NIK").fill(nik);
    await page.getByLabel("Nama lengkap ibu").fill(nama);
    await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-5556");
    await page.getByRole("button", { name: "Lanjut" }).click();
    const isianKelurahan = page.getByLabel("Kelurahan");
    await isianKelurahan.click();
    await isianKelurahan.fill("Bubutan");
    await page.getByRole("option", { name: /^Bubutan\b/ }).click();
    await page.getByLabel("Alamat lengkap").fill("Jl. Uji Tanpa Bidan Puskesmas No. 6");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal hari ke-2");
    await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
    await page.getByLabel("Anjuran perawatan di rumah").fill("Istirahat cukup");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));

    const ringkasan = page.locator("dl").filter({ hasText: "Puskesmas pembina" });
    await expect(ringkasan).toContainText("Puskesmas Gundih");
    await expect(page.getByText("Belum ada Bidan Kelurahan aktif di Puskesmas Gundih")).toBeVisible();
    await expect(page.getByText(/Pasien tetap dapat disimpan\. Notifikasi diteruskan ke Kepala Puskesmas\/Bidan Koordinator aktif/)).toBeVisible();
    await expect(page.getByText("Belum ada bidan kelurahan aktif", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    await expect(page.getByText("Pasien sudah dipulangkan")).toBeVisible();
  } finally {
    await admin.from("tr_discharge").delete().eq("nama_ibu", nama);
    if (idBidan.length) await admin.from("users").update({ is_active: true }).in("id", idBidan);
  }
});

test("Bidan RS melihat catatan bergiliran bila kelurahan punya beberapa bidan aktif", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: kel } = await admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single();
  const email = `bidan2-${Date.now()}@uji.test`;
  const { data: auth, error } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
  expect(error).toBeNull();
  const idBidan2 = auth!.user!.id;
  const nama = `Uji Banyak Bidan ${Date.now().toString().slice(-6)} (UJI E2E)`;
  const nik = `3593${Date.now().toString().slice(-12)}`;
  try {
    const { error: e } = await admin.from("users").insert({
      id: idBidan2,
      email,
      nama_lengkap: "Bidan Kelurahan Gundih 2 (UJI E2E)",
      no_whatsapp: `+6281100099${String(Date.now()).slice(-3)}`,
      role: "BIDAN_KELURAHAN",
      kelurahan_id: kel!.id,
    });
    expect(e).toBeNull();

    await masuk(page, "bidan.rs@uji.test");
    await page.getByLabel("NIK").fill(nik);
    await page.getByLabel("Nama lengkap ibu").fill(nama);
    await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-5557");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await pilihCari(page, "Kelurahan", "Gundih");
    await page.getByLabel("Alamat lengkap").fill("Jl. Uji Banyak Bidan No. 7");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum normal hari ke-2");
    await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
    await page.getByLabel("Anjuran perawatan di rumah").fill("Istirahat cukup");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));

    const ringkasan = page.locator("dl").filter({ hasText: "Puskesmas pembina" });
    await expect(ringkasan).toContainText("Bidan Kelurahan Gundih");
    await expect(ringkasan).toContainText("Bidan Kelurahan Gundih 2 (UJI E2E)");
    await expect(page.getByText("Salah satu ditugaskan secara bergiliran.")).toBeVisible();

    await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
    await expect(page.getByText("Pasien sudah dipulangkan")).toBeVisible();
  } finally {
    await admin.from("tr_discharge").delete().eq("nama_ibu", nama);
    await admin.from("users").delete().eq("id", idBidan2);
    await admin.auth.admin.deleteUser(idBidan2);
  }
});

test("Bidan kelurahan tidak dapat memulangkan pasien", async ({ page }) => {
  await masuk(page, "bidan.gundih@uji.test");
  await expect(page.getByRole("navigation", { name: "Menu utama" }).getByRole("link", { name: "Pulangkan pasien" })).toHaveCount(0);
  await page.goto("/krs");
  await expect(page).toHaveURL(/\/dashboard/);
});

test("Bidan kelurahan mengisi laporan bertanda bahaya dari tab data", async ({ page }) => {
  await masuk(page, "bidan.gundih@uji.test");
  await expect(page).toHaveURL(/\/dashboard/);

  const ms = await ukur(
    page,
    () => page.getByRole("link", { name: "Data ibu nifas", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible(),
  );
  console.log(`  pindah ke tab data: ${ms} ms`);

  await page.getByLabel("Kategori", { exact: true }).selectOption("menunggu");
  await expect(page).toHaveURL(/kategori=menunggu/);
  const baris = page.getByRole("row", { name: new RegExp(NAMA.replace(/[()]/g, "\\$&")) });
  await expect(baris).toBeVisible();
  await baris.getByRole("link", { name: "Isi laporan" }).click();

  await expect(page.getByRole("heading", { name: NAMA })).toBeVisible();
  await page.getByLabel("Suhu tubuh (°C)").fill("38.7");
  await page.getByText("Perdarahan banyak dari jalan lahir").click();
  await page.getByText("Ada masalah", { exact: true }).click();
  await page.getByLabel("Hasil anamnesis").fill("Tidak ada keluhan (UJI E2E)");
  await page.getByLabel("Hasil pemeriksaan").fill("Pemeriksaan umum baik (UJI E2E)");
  await page.getByLabel("Tata laksana").fill("Edukasi tanda bahaya (UJI E2E)");
  await page.getByRole("button", { name: "Simpan laporan kunjungan" }).click();
  await page.getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Tanda bahaya tercatat")).toBeVisible();
  await expect.poll(async () => (await templateWa()).filter((t) => t === "WA-EMERGENCY").length).toBe(3);
});

test("Kepala Puskesmas melihat Red Alert, kartu indikator, dan menindaklanjuti", async ({ page }) => {
  await masuk(page, "kapus.gundih@uji.test");
  await expect(page).toHaveURL(/\/dashboard/);

  const alert = page.locator("#red-alert");
  await expect(alert).toContainText(NAMA);
  const alarm = alert.getByRole("button", { name: /Alarm/ });
  await expect(alarm).toHaveAttribute("aria-pressed", "true");
  await alarm.click();
  await expect(alarm).toHaveAttribute("aria-pressed", "false");

  // 10 kartu indikator PRD 8.1 ada di tab Laporan
  await page.getByRole("link", { name: "Laporan", exact: true }).click();
  const kartu = page.getByRole("region", { name: "Indikator utama" }).getByRole("link");
  await expect(kartu).toHaveCount(10);

  await kartu.filter({ hasText: "Tanda bahaya nifas" }).click();
  await expect(page).toHaveURL(/kategori=tanda_bahaya/);
  await expect(page.getByRole("heading", { name: "Ibu nifas: tanda bahaya" })).toBeVisible();
  const baris = page.getByRole("row", { name: new RegExp(NAMA.replace(/[()]/g, "\\$&")) });
  await expect(baris).toBeVisible();

  const ms = await ukur(
    page,
    () => baris.getByRole("link", { name: "Detail" }).click(),
    () => expect(page.getByRole("heading", { level: 1, name: NAMA })).toBeVisible(),
  );
  console.log(`  buka detail pasien: ${ms} ms`);

  await page.getByLabel("Tindakan yang dilakukan").fill("Dirujuk ke IGD RSUD Dr. Soetomo (uji E2E)");
  await page.getByRole("button", { name: "Tandai sudah ditangani" }).click();
  await expect(page.getByText("sudah ditangani")).toBeVisible();
});

test("Bidan Koordinator memulangkan pasien di wilayah puskesmasnya", async ({ page }) => {
  await masuk(page, "bikor.gundih@uji.test");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole("navigation", { name: "Menu utama" }).getByRole("link", { name: "Pulangkan pasien" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pulangkan pasien" })).toBeVisible();

  // Default asal = Puskesmas Bikor sendiri, langkah 1 lanjut tanpa memilih RS.
  await page.getByLabel("NIK").fill(NIK_BIKOR);
  await page.getByLabel("Nama lengkap ibu").fill(NAMA_BIKOR);
  await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-3333");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await pilihCari(page, "Kelurahan", "Gundih");
  await page.getByLabel("Alamat lengkap").fill("Jl. Uji Bikor No. 3");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum spontan hari ke-1");
  await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
  await page.getByLabel("Anjuran perawatan di rumah").fill("ASI eksklusif");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
  await expect(page.getByText("Pasien sudah tercatat")).toBeVisible();
});

test("Bidan Koordinator mengganti asal ke rumah sakit", async ({ page }) => {
  const namaRs = NAMA_BIKOR.replace("Uji Bikor", "Uji Bikor RS");
  const nikRs = NIK_BIKOR.replace(/^3577/, "3576");
  await masuk(page, "bikor.gundih@uji.test");
  await page.getByRole("navigation", { name: "Menu utama" }).getByRole("link", { name: "Pulangkan pasien" }).click();
  const radioRs = page.getByRole("radio", { name: /Rumah sakit/ });
  await radioRs.click();
  await expect(radioRs).toBeChecked();
  await page.getByLabel("NIK").fill(nikRs);
  await page.getByLabel("Nama lengkap ibu").fill(namaRs);
  await page.getByLabel("Nomor WhatsApp aktif").fill("0812-0000-4444");
  await page.getByRole("button", { name: "Lanjut" }).click();
  // Langkah 1 tidak bisa dilewati tanpa memilih RS asal.
  await expect(page.getByText("Pilih rumah sakit asal")).toBeVisible();
  await page.getByLabel("Rumah sakit asal").click();
  await page.locator('[role="option"]').first().click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await pilihCari(page, "Kelurahan", "Gundih");
  await page.getByLabel("Alamat lengkap").fill("Jl. Uji Bikor RS No. 4");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Diagnosis sebelum dipulangkan").fill("Post partum spontan hari ke-1");
  await page.getByLabel("Diagnosis perawatan").fill("Observasi nifas");
  await page.getByLabel("Anjuran perawatan di rumah").fill("ASI eksklusif");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Tanggal kontrol ulang").fill(new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Simpan & pulangkan pasien" }).click();
  await expect(page.getByText("Pasien sudah tercatat")).toBeVisible();
});

test("Bidan kelurahan mencatat tanda bahaya lalu Bidan Koordinator menindaklanjuti Red Alert", async ({ page }) => {
  await masuk(page, "bidan.gundih@uji.test");
  await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible();
  const baris = page.getByRole("row", { name: new RegExp(NAMA_BIKOR.replace(/[()]/g, "\\$&")) });
  await expect(baris).toBeVisible();
  await baris.getByRole("link", { name: "Isi laporan" }).click();

  await expect(page.getByRole("heading", { name: NAMA_BIKOR })).toBeVisible();
  await page.getByLabel("Suhu tubuh (°C)").fill("38.7");
  await page.getByText("Perdarahan banyak dari jalan lahir").click();
  await page.getByText("Ada masalah", { exact: true }).click();
  await page.getByLabel("Hasil anamnesis").fill("Tidak ada keluhan (UJI E2E)");
  await page.getByLabel("Hasil pemeriksaan").fill("Pemeriksaan umum baik (UJI E2E)");
  await page.getByLabel("Tata laksana").fill("Edukasi tanda bahaya (UJI E2E)");
  await page.getByRole("button", { name: "Simpan laporan kunjungan" }).click();
  await page.getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Tanda bahaya tercatat")).toBeVisible();
  await expect.poll(async () => (await templateWa(NAMA_BIKOR)).filter((t) => t === "WA-EMERGENCY").length).toBe(3);

  await masuk(page, "bikor.gundih@uji.test");
  await page.goto(`/dashboard/pasien/${await idPasien(NAMA_BIKOR)}`);
  await expect(page.getByText("Tidak ada keluhan (UJI E2E)")).toBeVisible();
  await expect(page.getByText("Pemeriksaan umum baik (UJI E2E)")).toBeVisible();
  await expect(page.getByText("Edukasi tanda bahaya (UJI E2E)")).toBeVisible();
  await page.getByLabel("Tindakan yang dilakukan").fill("Dirujuk ke IGD (UJI E2E)");
  await page.getByRole("button", { name: "Tandai sudah ditangani" }).click();
  await expect(page.getByText("sudah ditangani")).toBeVisible();
});

test("Bidan Koordinator mengedit data ibu lalu menghapusnya dari daftar tampil", async ({ page }) => {
  await masuk(page, "bikor.gundih@uji.test");
  await page.goto(`/dashboard/pasien/${await idPasien(NAMA_BIKOR)}`);

  await page.getByLabel("Alamat lengkap").fill("Jl. Uji Bikor No. 5");
  await page.getByLabel("Alasan perubahan").fill("Uji E2E koreksi alamat");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.getByText("Data ibu tersimpan.")).toBeVisible();
  await expect(page.getByText(/Jl\. Uji Bikor No\. 5/)).toBeAttached();

  await page.getByText("Hapus data ibu", { exact: true }).click();
  await page.getByLabel("Alasan penghapusan").fill("Uji E2E data ganda");
  await page.getByRole("button", { name: "Hapus dari daftar tampil" }).click();
  await expect(page.getByText("Data ibu dihapus dari daftar tampil.")).toBeVisible();

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(NAMA_BIKOR.replace(/[()]/g, "\\$&")) })).toHaveCount(0);
});

test("Hapus permanen hanya untuk Superadmin", async ({ page }) => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const id = await idPasien(NAMA_BIKOR);

  await masuk(page, "kapus.gundih@uji.test");
  await page.goto(`/dashboard/pasien/${id}`);
  await expect(page.getByRole("button", { name: "Hapus permanen" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pulihkan data" })).toHaveCount(0);

  await masuk(page, "dinkes@uji.test");
  await page.goto(`/dashboard/pasien/${id}`);
  await expect(page.getByText(/sudah dihapus dari daftar tampil/)).toBeVisible();
  await page.getByText("Hapus data ibu", { exact: true }).click();
  await page.getByLabel("Konfirmasi").fill("HAPUS");
  await page.getByLabel("Alasan hapus permanen").fill("Uji E2E hapus permanen");
  await page.getByRole("button", { name: "Hapus permanen" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await expect
    .poll(async () => {
      const { data } = await db.from("tr_discharge").select("id").eq("id", id);
      return (data ?? []).length;
    })
    .toBe(0);
  const { data: audit } = await db.from("log_audit_admin").select("target_id").eq("target_id", id).eq("aksi", "hapus_permanen_pasien");
  expect((audit ?? []).length).toBeGreaterThanOrEqual(1);
});

test("Dinkes: filter dan tab bekerja tanpa muat ulang halaman", async ({ page }) => {
  await masuk(page, "dinkes@uji.test");
  await expect(page.getByRole("link", { name: "Hari ini", exact: true })).toBeVisible();
  await page.evaluate(() => ((window as unknown as { penanda: number }).penanda = 1));

  await page.getByRole("link", { name: "Laporan", exact: true }).click();
  await page.getByLabel("Puskesmas", { exact: true }).selectOption({ label: "Puskesmas Gundih" });
  await expect(page).toHaveURL(/puskesmas_id=/);
  await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
  await expect(page).toHaveURL(/tab=data.*|.*puskesmas_id=.*tab=data/);
  await expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Isi laporan" })).toHaveCount(0);

  const [unduhan] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Unduh CSV" }).click(),
  ]);
  expect(unduhan.suggestedFilename()).toMatch(/^sim-nifas-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);

  // Penanda di window tetap ada = navigasi sisi klien, bukan muat ulang penuh.
  expect(await page.evaluate(() => (window as unknown as { penanda?: number }).penanda)).toBe(1);
});

test("Dashboard: tanpa horizontal scroll dan filter tanggal sederhana bekerja", async ({ page }) => {
  await masuk(page, "bidan.gundih@uji.test");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible();

  for (const lebar of [1440, 1280, 1024]) {
    await page.setViewportSize({ width: lebar, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => {
      const table = document.querySelector("#data-pasien table");
      const wadah = table?.parentElement;
      return wadah ? wadah.scrollWidth - wadah.clientWidth : 0;
    })).toBeLessThanOrEqual(0);
  }

  const cari = page.getByLabel("Cari ibu nifas");
  await cari.fill("Siti Seed");
  await expect(page.locator("#data-pasien tbody tr")).toHaveCount(1);
  await expect(page.locator("#data-pasien tbody tr")).toContainText("Siti Seed");
  await cari.fill("tidak-ada-xyz");
  await expect(page.getByText("Tidak ada ibu nifas pada pilihan ini")).toBeVisible();
  await cari.fill("");

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await expect(page.locator("table").first()).toBeHidden();
  await cari.fill("Siti Seed");
  await expect(page.locator("#data-pasien li")).toHaveCount(1);
  await expect(page.locator("#data-pasien li")).toContainText("Siti Seed");
  await cari.fill("tidak-ada-xyz");
  await expect(page.getByText("Tidak ada ibu nifas pada pilihan ini")).toBeVisible();
  await cari.fill("");
  await page.setViewportSize({ width: 1280, height: 900 });

  const periode = page.getByLabel("Periode KRS");
  await periode.selectOption("7");
  await expect(page).toHaveURL(/start_date=/);
  await periode.selectOption("custom");
  await page.getByLabel("Dari tanggal").fill("2026-12-31");
  await page.getByLabel("Sampai tanggal").fill("2026-12-01");
  await page.getByRole("button", { name: "Tampilkan" }).click();
  await expect(page.getByText("Tanggal Dari tidak boleh setelah tanggal Sampai")).toBeVisible();
  await page.getByLabel("Dari tanggal").fill("2026-12-01");
  await page.getByLabel("Sampai tanggal").fill("2026-12-10");
  await page.getByRole("button", { name: "Tampilkan" }).click();
  await expect(page).toHaveURL(/start_date=2026-12-01/);
  await page.getByRole("button", { name: "Hapus filter" }).click();
  await expect(page).not.toHaveURL(/start_date=/);

  await page.getByRole("link", { name: "Laporan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Status kesehatan ibu nifas" })).toBeVisible();
  await page.getByRole("link", { name: "Hari ini", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bidan Kelurahan Gundih");
});

test("Dashboard: paginasi server data ibu nifas, search, dan reset halaman", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const marker = `(UJI PAGINASI ${Date.now().toString().slice(-6)})`;
  const { data: kel } = await admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single();
  const { data: rs } = await admin.from("m_rumah_sakit").select("id").limit(1).single();
  const { data: bidanRs } = await admin.from("users").select("id").eq("email", "bidan.rs@uji.test").single();
  const besok = new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10);
  const suf = Date.now().toString().slice(-8);
  const rows = Array.from({ length: 25 }, (_, i) => ({
    nik: `357899${suf}${String(i).padStart(2, "0")}`,
    nama_ibu: `Ibu Paginasi ${String(i + 1).padStart(2, "0")} ${marker}`,
    alamat_lengkap: `Jl. Paginasi No. ${i + 1}, RT 01/RW 02`,
    kelurahan_id: kel!.id,
    no_whatsapp_ibu: `+62812${suf.slice(-6)}${String(i).padStart(2, "0")}`,
    diagnosis_sebelum_pulang: "Post partum spontan",
    diagnosis_perawatan: "Observasi nifas",
    rekomendasi_perawatan_rumah: "Kontrol sesuai jadwal",
    jadwal_kunjungan_ulang: besok,
    faskes_kunjungan_ulang: "PUSKESMAS",
    rs_asal_id: rs!.id,
    bidan_rs_id: bidanRs!.id,
    waktu_krs: new Date(Date.now() - i * 1000).toISOString(),
  }));
  try {
    const { error } = await admin.from("tr_discharge").insert(rows);
    expect(error).toBeNull();

    await masuk(page, "dinkes@uji.test");
    await page.goto("/dashboard?tab=data");
    const cari = page.getByLabel("Cari ibu nifas");
    await cari.fill(marker);
    await expect(page).toHaveURL(/cari=/);
    const baris = page.locator("#data-pasien tbody tr");
    await expect(baris).toHaveCount(20);
    await expect(page.getByText("1–20 dari 25")).toBeVisible();

    await page.getByRole("link", { name: "Berikutnya" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(baris).toHaveCount(5);
    await expect(page.getByText("21–25 dari 25")).toBeVisible();

    await cari.fill(`${marker} tidak-ada`);
    await expect(page).not.toHaveURL(/[?&]page=2/);
    await expect(page.getByText("Tidak ada ibu nifas pada pilihan ini")).toBeVisible();

    await page.getByRole("button", { name: "Hapus filter" }).click();
    await expect(page).not.toHaveURL(/cari=/);
  } finally {
    const { data: dibuat } = await admin.from("tr_discharge").select("id").like("nama_ibu", `%${marker}%`);
    const ids = (dibuat ?? []).map((r) => r.id as string);
    if (ids.length) {
      await admin.from("log_notifikasi_wa").delete().in("discharge_id", ids);
      await admin.from("tr_discharge").delete().in("id", ids);
    }
  }
});

test("Admin: tab form, kartu mobile, dan tanpa horizontal scroll", async ({ page }) => {
  await masuk(page, "dinkes@uji.test");
  await page.goto("/admin");
  await expect(page.getByRole("tab", { name: "Akun tenaga kesehatan" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Buat akun" })).toBeVisible();
  for (const [tab, tombol] of [["Puskesmas", "Simpan Puskesmas"], ["Rumah sakit", "Simpan RS"], ["Kelurahan", "Simpan kelurahan"]]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("button", { name: tombol })).toBeVisible();
  }
  for (const lebar of [1440, 1280, 1024]) {
    await page.setViewportSize({ width: lebar, height: 900 });
    await expect(page.locator("table").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await expect(page.locator("table").first()).toBeHidden();
  await expect(page.getByRole("button", { name: "Edit akun" }).first()).toBeVisible();
});

test("Dinkes mengubah akun dan audit tercatat", async ({ page }) => {
  await masuk(page, "dinkes@uji.test");
  await page.goto("/admin");

  const tabelAkun = page.locator("table").first();
  await tabelAkun.getByRole("row", { name: /Admin Dinkes/ }).getByRole("button", { name: "Edit akun" }).click();
  const modal = page.getByRole("dialog", { name: "Edit akun" });
  await modal.getByLabel("Nama lengkap").fill("Admin Dinkes (UJI E2E)");
  await modal.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("status")).toContainText("Akun diperbarui.");

  const audit = page.locator("table").nth(1);
  await expect(audit.getByRole("cell", { name: "Akun", exact: true }).first()).toBeVisible();
  await expect(audit.getByRole("cell", { name: "Ubah", exact: true }).first()).toBeVisible();

  // Kembalikan nama akun uji agar run berikutnya konsisten.
  await page.goto("/admin");
  const barisUbah = page.locator("table").first().getByRole("row", { name: /Admin Dinkes \(UJI E2E\)/ });
  await barisUbah.getByRole("button", { name: "Edit akun" }).click();
  const modalUbah = page.getByRole("dialog", { name: "Edit akun" });
  await modalUbah.getByLabel("Nama lengkap").fill("Admin Dinkes");
  await modalUbah.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("status")).toContainText("Akun diperbarui.");
});

test("Aktivasi bidan menugaskan pasien tanpa bidan sesuai kelurahan", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const suf = Date.now().toString().slice(-6);
  const email = `bidan-bubutan-${suf}@uji.test`;
  const namaGundih = `Uji Tugas Gundih ${suf} (UJI E2E)`;
  const namaBubutan = `Uji Tugas Bubutan ${suf} (UJI E2E)`;
  const namaTerhapus = `Uji Tugas Terhapus ${suf} (UJI E2E)`;
  const namaDikunjungi = `Uji Tugas Dikunjungi ${suf} (UJI E2E)`;
  const besok = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
  const { data: pusk } = await admin.from("m_puskesmas").select("id").eq("nama_puskesmas", "Puskesmas Gundih").single();
  const { data: kelurahan } = await admin.from("m_kelurahan").select("id, nama_kelurahan").eq("puskesmas_id", pusk!.id);
  const kelGundih = kelurahan!.find((k) => k.nama_kelurahan === "Gundih")!;
  const kelBubutan = kelurahan!.find((k) => k.nama_kelurahan === "Bubutan")!;
  const { data: bidanGundih } = await admin.from("users").select("id").eq("email", "bidan.gundih@uji.test").single();
  const { data: bidanRs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  const { data: bidanPusk } = await admin
    .from("users")
    .select("id, is_active")
    .eq("role", "BIDAN_KELURAHAN")
    .in("kelurahan_id", kelurahan!.map((k) => k.id));
  const idTarget = (await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true })).data?.user?.id;
  const idPasien: Record<string, string> = {};
  const nik = (n: number) => `3576${String(Date.now()).slice(-11)}${n}`;

  try {
    expect(idTarget).toBeTruthy();
    const { error: eUser } = await admin.from("users").insert({
      id: idTarget!, email, nama_lengkap: `Bidan Bubutan ${suf} (UJI E2E)`, no_whatsapp: `+62813${suf}`,
      role: "BIDAN_KELURAHAN", kelurahan_id: kelBubutan.id, is_active: false,
    });
    expect(eUser).toBeNull();
    if (bidanPusk?.length) {
      const { error } = await admin.from("users").update({ is_active: false }).in("id", bidanPusk.map((b) => b.id));
      expect(error).toBeNull();
    }

    const tambahPasien = async (nama: string, kelurahanId: string, nomor: number) => {
      const { data, error } = await admin.from("tr_discharge").insert({
        nik: nik(nomor), nama_ibu: nama, kelurahan_id: kelurahanId, alamat_lengkap: "Jl. Uji Penugasan",
        no_whatsapp_ibu: "+6281200005555", diagnosis_sebelum_pulang: "Post partum normal",
        diagnosis_perawatan: "Observasi nifas", rekomendasi_perawatan_rumah: "Istirahat cukup",
        jadwal_kunjungan_ulang: besok, faskes_kunjungan_ulang: "PUSKESMAS",
        rs_asal_id: bidanRs!.rumah_sakit_id, bidan_rs_id: bidanRs!.id, waktu_krs: new Date().toISOString(),
      }).select("id").single();
      expect(error).toBeNull();
      idPasien[nama] = data!.id;
    };
    await tambahPasien(namaGundih, kelGundih.id, 1);
    await tambahPasien(namaBubutan, kelBubutan.id, 2);
    await tambahPasien(namaTerhapus, kelGundih.id, 3);
    await tambahPasien(namaDikunjungi, kelGundih.id, 4);
    await admin.from("tr_discharge").update({ dihapus_pada: new Date().toISOString() }).eq("id", idPasien[namaTerhapus]);
    await admin.from("tr_discharge").update({ status_kunjungan: "VISITED_ON_TIME" }).eq("id", idPasien[namaDikunjungi]);
    await admin.from("users").update({ is_active: true }).eq("id", bidanGundih!.id);

    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    await page.getByPlaceholder("Cari nama, email, atau WhatsApp").fill(email);
    const baris = page.locator("table").first().getByRole("row", { name: new RegExp(email) });
    await expect(baris).toBeVisible();
    await baris.getByRole("button", { name: "Aktifkan" }).click();
    const dialog = page.getByRole("dialog", { name: "Aktifkan akun?" });
    await dialog.getByRole("button", { name: "Aktifkan" }).click();
    await expect(page.getByRole("status")).toContainText("Akun diaktifkan.");

    const { data: hasil } = await admin
      .from("tr_discharge")
      .select("nama_ibu, bidan_kelurahan_id")
      .in("nama_ibu", [namaGundih, namaBubutan, namaTerhapus, namaDikunjungi]);
    const peta = new Map((hasil ?? []).map((p) => [p.nama_ibu, p.bidan_kelurahan_id]));
    expect(peta.get(namaGundih)).toBe(bidanGundih!.id);
    expect(peta.get(namaBubutan)).toBe(idTarget);
    expect(peta.get(namaTerhapus)).toBeNull();
    expect(peta.get(namaDikunjungi)).toBeNull();
  } finally {
    await admin.from("tr_discharge").delete().in("nama_ibu", [namaGundih, namaBubutan, namaTerhapus, namaDikunjungi]);
    if (idTarget) {
      await admin.from("log_audit_admin").delete().eq("target_id", idTarget);
      await admin.from("users").delete().eq("id", idTarget);
      await admin.auth.admin.deleteUser(idTarget);
    }
    for (const b of bidanPusk ?? []) await admin.from("users").update({ is_active: b.is_active }).eq("id", b.id);
  }
});

test("Admin: konfirmasi buang, edit email/sandi, dan rollback Auth gagal", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const suf = Date.now().toString().slice(-6);
  const emailAwal = `admin-${suf}@uji.test`;
  const emailBaru = `admin-baru-${suf}@uji.test`;
  const namaAwal = `Akun Uji ${suf} (UJI E2E)`;
  const sandiAwal = process.env.AKUN_UJI_PASSWORD!;
  const sandiBaru = `SandiBaru${suf}!`;
  const { data: rs } = await admin.from("m_rumah_sakit").select("id").limit(1).single();
  const { data: authUser, error: eAuthUser } = await admin.auth.admin.createUser({ email: emailAwal, password: sandiAwal, email_confirm: true });
  expect(eAuthUser).toBeNull();
  const id = authUser!.user!.id;
  const { error: eInsert } = await admin.from("users").insert({
    id, nama_lengkap: namaAwal, email: emailAwal, no_whatsapp: `+62812${suf}`, role: "BIDAN_RS", rumah_sakit_id: rs!.id, is_active: true,
  });
  expect(eInsert).toBeNull();

  try {
    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    await page.getByPlaceholder("Cari nama, email, atau WhatsApp").fill(emailAwal);
    const baris = page.locator("table").first().getByRole("row", { name: new RegExp(`Akun Uji ${suf}`) });
    await expect(baris).toBeVisible();

    // Ketik kueri PilihCari lalu blur tanpa memilih: nilainya kembali awal, Batal menutup langsung.
    await baris.getByRole("button", { name: "Edit akun" }).click();
    const modal = page.getByRole("dialog", { name: "Edit akun" });
    const comboPuskesmas = modal.locator('input[role="combobox"]').first();
    await comboPuskesmas.click();
    await comboPuskesmas.fill("Gundih");
    await modal.getByLabel("Nama lengkap").click();
    await modal.getByRole("button", { name: "Batal" }).click();
    await expect(modal).toBeHidden();

    // Konfirmasi buang perubahan lewat PilihCari; fokus awal di tombol Buang perubahan.
    await baris.getByRole("button", { name: "Edit akun" }).click();
    await comboPuskesmas.click();
    await comboPuskesmas.fill("Gundih");
    await page.locator('[role="option"]', { hasText: "Puskesmas Gundih" }).first().click();
    await page.keyboard.press("Escape");
    const buang = page.getByRole("alertdialog", { name: "Buang perubahan?" });
    await expect(buang).toBeVisible();
    await expect(buang.getByRole("button", { name: "Buang perubahan" })).toBeFocused();
    await buang.getByRole("button", { name: "Lanjut mengedit" }).click();
    await expect(modal).toBeVisible();
    await expect(comboPuskesmas).toBeFocused();
    await modal.getByRole("button", { name: "Batal" }).click();
    await buang.getByRole("button", { name: "Buang perubahan" }).click();
    await expect(modal).toBeHidden();
    await baris.getByRole("button", { name: "Edit akun" }).click();
    await expect(modal.locator('input[name="puskesmas_id"]')).toHaveValue("");

    // Auth gagal (email duplikat) -> seluruh baris users dikembalikan, termasuk pilihan PilihCari.
    const comboUlang = modal.locator('input[role="combobox"]').first();
    await comboUlang.click();
    await comboUlang.fill("Gundih");
    await page.locator('[role="option"]', { hasText: "Puskesmas Gundih" }).first().click();
    await expect(comboUlang).toHaveValue("Puskesmas Gundih");
    await page.mouse.click(5, 5);
    const buangLuar = page.getByRole("alertdialog", { name: "Buang perubahan?" });
    await expect(buangLuar).toBeVisible();
    await buangLuar.getByRole("button", { name: "Lanjut mengedit" }).click();
    await expect(modal).toBeVisible();
    await modal.getByLabel("Nama lengkap").fill("Nama Gagal (UJI E2E)");
    await modal.getByLabel("Email").fill("dinkes@uji.test");
    await modal.getByLabel("Kata sandi baru").fill(sandiBaru);
    await modal.getByRole("button", { name: "Simpan" }).click();
    await expect(modal.getByRole("alert")).toBeVisible();
    await expect(comboUlang).toHaveValue("Puskesmas Gundih");
    await expect(modal.getByLabel("Kata sandi baru")).toHaveValue(sandiBaru);
    await expect(modal.locator('input[name="puskesmas_id"]')).not.toHaveValue("");
    const { data: setelahGagal } = await admin.from("users").select("nama_lengkap, email, puskesmas_id").eq("id", id).single();
    expect(setelahGagal?.nama_lengkap).toBe(namaAwal);
    expect(setelahGagal?.email).toBe(emailAwal);
    expect(setelahGagal?.puskesmas_id).toBeNull();

    // Submit ulang dengan pesan error yang sama tetap memulihkan isian form.
    const responseKedua = page.waitForResponse((r) => r.request().method() === "POST");
    await modal.getByRole("button", { name: "Simpan" }).click();
    await responseKedua;
    await expect(modal.getByRole("alert")).toBeVisible();
    await expect(modal.getByLabel("Nama lengkap")).toHaveValue("Nama Gagal (UJI E2E)");
    await expect(modal.getByLabel("Kata sandi baru")).toHaveValue(sandiBaru);
    await expect(comboUlang).toHaveValue("Puskesmas Gundih");

    // Perbaiki email lalu simpan ulang: sandi yang diisi saat error tetap terpakai.
    await modal.getByLabel("Email").fill(emailBaru);
    await modal.getByRole("button", { name: "Simpan" }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Akun diperbarui.");
    const { data: sesudah } = await admin.from("users").select("email").eq("id", id).single();
    expect(sesudah?.email).toBe(emailBaru);
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data: signIn, error: eSign } = await anon.auth.signInWithPassword({ email: emailBaru, password: sandiBaru });
    expect(eSign).toBeNull();
    expect(signIn.user?.id).toBe(id);
    const { data: audit } = await admin.from("log_audit_admin").select("aksi").eq("target_id", id);
    expect(audit?.map((a) => a.aksi).sort()).toEqual(["reset_sandi", "ubah"]);

    // Reset sandi saja: whitespace ditolak; reset valid mencatat ubah + reset_sandi.
    await page.getByPlaceholder("Cari nama, email, atau WhatsApp").fill(emailBaru);
    const barisBaru = page.locator("table").first().locator("tbody tr").filter({ hasText: emailBaru });
    await barisBaru.getByRole("button", { name: "Edit akun" }).click();
    await modal.getByLabel("Kata sandi baru").fill("        ");
    await modal.getByRole("button", { name: "Simpan" }).click();
    await expect(modal.getByRole("alert")).toContainText("Kata sandi minimal 8 karakter");
    await modal.getByLabel("Kata sandi baru").fill(`SandiReset${suf}!`);
    await modal.getByRole("button", { name: "Simpan" }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Akun diperbarui.");
    const { data: auditReset } = await admin.from("log_audit_admin").select("aksi").eq("target_id", id);
    expect(auditReset?.map((a) => a.aksi).sort()).toEqual(["reset_sandi", "reset_sandi", "ubah", "ubah"]);
  } finally {
    await admin.from("log_audit_admin").delete().eq("target_id", id);
    await admin.from("users").delete().eq("id", id);
    await admin.auth.admin.deleteUser(id);
  }
});

test("Akun: pagination klien 20 baris", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const suf = Date.now().toString().slice(-6);
  const ids: string[] = [];
  const { data: kel } = await admin.from("m_kelurahan").select("id, nama_kelurahan").limit(1).single();
  try {
    for (let i = 0; i < 21; i++) {
      const email = `pagin-${suf}-${i}@uji.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
      expect(error).toBeNull();
      const id = data!.user!.id;
      ids.push(id);
      const { error: eInsert } = await admin.from("users").insert({
        id, nama_lengkap: `Pagin ${suf} ${String(i).padStart(2, "0")}`, email, no_whatsapp: `+62813${suf.slice(-4)}${String(i).padStart(2, "0")}`, role: "BIDAN_KELURAHAN", kelurahan_id: kel!.id, is_active: true,
      });
      expect(eInsert).toBeNull();
    }
    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Akun tenaga kesehatan" }) });
    await panel.getByPlaceholder("Cari nama, email, atau WhatsApp").fill(`Pagin ${suf}`);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByRole("button", { name: "Berikutnya" }).click();
    await expect(panel.getByText("21–21 dari 21")).toBeVisible();

    // Filter Role reset ke halaman 1; gabung dengan Faskes dan Status (AND).
    await panel.getByLabel("Filter role").selectOption("BIDAN_KELURAHAN");
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    const filterFaskes = panel.getByLabel("Filter faskes");
    await filterFaskes.click();
    await filterFaskes.fill(kel!.nama_kelurahan);
    await page.getByRole("option", { name: kel!.nama_kelurahan, exact: true }).click();
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByLabel("Filter status").selectOption("aktif");
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByRole("button", { name: "Edit akun" }).first().click();
    const modalEdit = page.getByRole("dialog", { name: "Edit akun" });
    await modalEdit.getByLabel("Nama lengkap").fill(`Pagin ${suf} Edit`);
    await modalEdit.getByRole("button", { name: "Simpan" }).click();
    await expect(modalEdit).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Akun diperbarui.");
    await panel.getByRole("button", { name: "Nonaktifkan" }).first().click();
    const dialogNonaktif = page.getByRole("dialog", { name: "Nonaktifkan akun?" });
    await expect(dialogNonaktif).toBeVisible();
    await dialogNonaktif.getByRole("button", { name: "Nonaktifkan" }).click();
    await expect(page.getByRole("status")).toContainText("Akun dinonaktifkan.");
    await expect(page.getByRole("status")).toHaveCount(1);
    await expect(page.getByRole("dialog", { name: "Nonaktifkan akun?" })).toBeHidden();
    const { data: statusAkun } = await admin.from("users").select("is_active").like("email", `pagin-${suf}-%`);
    expect(statusAkun?.filter((u) => !u.is_active)).toHaveLength(1);
  } finally {
    for (const id of ids) {
      await admin.from("users").delete().eq("id", id);
      await admin.auth.admin.deleteUser(id);
    }
  }
});

test("Admin: ubah role ke Bidan Kelurahan menugaskan pasien tanpa bidan", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const suf = Date.now().toString().slice(-6);
  const email = `role-${suf}@uji.test`;
  const namaPasien = `Pasien Tugas ${suf} (UJI E2E)`;
  const { data: kel } = await admin.from("m_kelurahan").select("id, nama_kelurahan, puskesmas_id").neq("nama_kelurahan", "Gundih").limit(1).single();
  const { data: rs } = await admin.from("m_rumah_sakit").select("id").limit(1).single();
  const { data: bidanRs } = await admin.from("users").select("id").eq("email", "bidan.rs@uji.test").single();
  const { data: authUser, error: eAuth } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
  expect(eAuth).toBeNull();
  const id = authUser!.user!.id;
  let pasienId: string | null = null;

  try {
    const { data: pasien, error: ePasien } = await admin.from("tr_discharge").insert({
      nik: `3579${suf}${String(Date.now()).slice(-6)}`, nama_ibu: namaPasien, alamat_lengkap: "Jl. Uji Tugas No. 3",
      kelurahan_id: kel!.id, puskesmas_id: kel!.puskesmas_id, no_whatsapp_ibu: "+6281200003333", diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka perineum", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
      jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10), faskes_kunjungan_ulang: "PUSKESMAS",
      rs_asal_id: rs!.id, bidan_rs_id: bidanRs!.id, waktu_krs: new Date().toISOString(),
    }).select("id").single();
    expect(ePasien).toBeNull();
    pasienId = pasien!.id;
    await admin.from("tr_discharge").update({ bidan_kelurahan_id: null }).eq("id", pasienId);
    const { error: eUser } = await admin.from("users").insert({
      id, nama_lengkap: `Akun Role ${suf} (UJI E2E)`, email, no_whatsapp: `+62812${suf}`, role: "BIDAN_RS", rumah_sakit_id: rs!.id, is_active: true,
    });
    expect(eUser).toBeNull();

    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    await page.getByPlaceholder("Cari nama, email, atau WhatsApp").fill(email);
    const baris = page.locator("table").first().getByRole("row", { name: new RegExp(`Akun Role ${suf}`) });
    await baris.getByRole("button", { name: "Edit akun" }).click();
    const modal = page.getByRole("dialog", { name: "Edit akun" });
    await modal.locator('select[name="role"]').selectOption("BIDAN_KELURAHAN");
    const comboKel = modal.locator('input[role="combobox"]').nth(2);
    await comboKel.click();
    await comboKel.fill(kel!.nama_kelurahan);
    await page.locator('[role="option"]').filter({ hasText: new RegExp(`^${kel!.nama_kelurahan}`) }).first().click();
    await modal.getByRole("button", { name: "Simpan" }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Akun diperbarui.");
    const { data: setelah } = await admin.from("tr_discharge").select("bidan_kelurahan_id").eq("id", pasienId!).single();
    expect(setelah?.bidan_kelurahan_id).toBe(id);
  } finally {
    if (pasienId) await admin.from("tr_discharge").delete().eq("id", pasienId);
    await admin.from("log_audit_admin").delete().eq("target_id", id);
    await admin.from("users").delete().eq("id", id);
    await admin.auth.admin.deleteUser(id);
  }
});

test("Tindakan admin: filter dan pagination server-side lewat URL", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const aktor = `Admin Uji ${Date.now().toString().slice(-6)}`;
  const { error: eLog } = await admin.from("log_audit_admin").insert(
    Array.from({ length: 21 }, (_, i) => ({ aktor_nama: aktor, aktor_role: "SUPERADMIN_DINKES", aksi: "tambah", target_tabel: "users", detail: { uji: i } })),
  );
  expect(eLog).toBeNull();

  try {
    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tindakan admin" }) });
    await panel.getByPlaceholder("Cari nama admin").fill(aktor);
    await expect(page).toHaveURL(/aq=/);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByRole("link", { name: "Berikutnya" }).click();
    await expect(page).toHaveURL(/apage=2/);
    await expect(panel.getByText("21–21 dari 21")).toBeVisible();
    await page.goto(`/admin?aq=${encodeURIComponent(aktor)}&apage=99`);
    await expect(page).not.toHaveURL(/apage=99/);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByRole("button", { name: "Hapus filter" }).click();
    await expect(page).not.toHaveURL(/aq=|apage=/);

    // Filter Admin (combobox), Target, dan kombinasi AND.
    const filterAdmin = panel.getByLabel("Filter admin");
    await filterAdmin.click();
    await filterAdmin.fill(aktor);
    await page.getByRole("option", { name: aktor, exact: true }).click();
    await expect(page).toHaveURL(/aaktor=/);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByLabel("Filter target").selectOption("users");
    await expect(page).toHaveURL(/atarget=users/);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByLabel("Filter tindakan").selectOption("ubah");
    await expect(page).toHaveURL(/aaksi=ubah/);
    await expect(panel.getByText("Tidak ada tindakan yang cocok.").first()).toBeVisible();
    await panel.getByRole("button", { name: "Hapus filter" }).click();
    await expect(page).not.toHaveURL(/aq=|aaktor=|aaksi=|atarget=|apage=/);

    // Dua filter diganti berurutan cepat sebelum navigasi selesai: keduanya tetap tersimpan.
    await panel.getByLabel("Filter target").selectOption("users");
    await panel.getByLabel("Filter tindakan").selectOption("ubah");
    await expect(page).toHaveURL(/atarget=users/);
    await expect(page).toHaveURL(/aaksi=ubah/);
    await panel.getByRole("button", { name: "Hapus filter" }).click();
    await expect(page).not.toHaveURL(/atarget=|aaksi=/);

    // Ketik aq lalu ganti filter sebelum debounce selesai: keduanya tetap tergabung AND.
    await panel.getByPlaceholder("Cari nama admin").fill(aktor);
    await panel.getByLabel("Filter target").selectOption("users");
    await expect(page).toHaveURL(/atarget=users/);
    await expect(page).toHaveURL(/aq=/);
    await expect(panel.getByText("1–20 dari 21")).toBeVisible();
    await panel.getByRole("button", { name: "Hapus filter" }).click();
    await expect(page).not.toHaveURL(/atarget=|aq=/);

    // aq hanya wildcard tidak boleh dianggap filter aktif.
    await page.goto("/admin?aq=%25");
    await expect(panel.getByPlaceholder("Cari nama admin")).toHaveValue("");
    await expect(panel.getByRole("button", { name: "Hapus filter" })).toHaveCount(0);
  } finally {
    await admin.from("log_audit_admin").delete().eq("aktor_nama", aktor);
  }
});

test("Tindakan admin: alert dan fallback bila migrasi RPC belum diterapkan", async ({ page }) => {
  test.skip(await migrasiAktorTersedia(), "RPC aktor_admin_unik sudah tersedia; jalur fallback hanya untuk DB belum termigrasi.");
  await masuk(page, "dinkes@uji.test");
  await page.goto("/admin");
  const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tindakan admin" }) });
  await expect(panel.getByRole("alert")).toContainText("Daftar admin untuk filter belum tersedia");
  await expect(panel.getByLabel("Filter admin")).toBeVisible();
});

test("RPC aktor_admin_unik menolak role non-Superadmin", async () => {
  test.skip(!(await migrasiAktorTersedia()), "Migrasi aktor_admin_unik belum diterapkan di database ini.");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error: eLogin } = await anon.auth.signInWithPassword({ email: "bidan.rs@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
  expect(eLogin).toBeNull();
  const { error } = await anon.rpc("aktor_admin_unik");
  expect(error).not.toBeNull();
  expect(error?.message ?? "").toMatch(/Superadmin|permission|42501/i);
  const tamu = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error: errorTamu } = await tamu.rpc("aktor_admin_unik");
  expect(errorTamu).not.toBeNull();
});

test("Tindakan admin: filter Admin memakai distinct SQL, bukan 1000 baris pertama", async ({ page }) => {
  test.skip(!(await migrasiAktorTersedia()), "Migrasi aktor_admin_unik belum diterapkan di database ini.");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const prefix = `UJI-DISTINCT-${Date.now().toString().slice(-6)}-`;
  const aktorTerakhir = `${prefix}1000`;
  const { error: eLog } = await admin.from("log_audit_admin").insert(
    Array.from({ length: 1001 }, (_, i) => ({
      aktor_nama: `${prefix}${String(i).padStart(4, "0")}`,
      aktor_role: "SUPERADMIN_DINKES",
      aksi: "tambah",
      target_tabel: "users",
    })),
  );
  expect(eLog).toBeNull();
  try {
    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    const filterAdmin = page.getByLabel("Filter admin");
    await filterAdmin.click();
    await filterAdmin.fill("1000");
    await expect(page.getByRole("option", { name: aktorTerakhir, exact: true })).toBeVisible();
  } finally {
    await admin.from("log_audit_admin").delete().like("aktor_nama", `${prefix}%`);
  }
});

test("tautan kedaluwarsa: ditolak tanpa login, tetap bisa dilaporkan bidan kelurahan yang login", async ({ page, request }) => {
  // Pasien uji yang pulang 10 hari lalu: tautan WA (7 hari) sudah kedaluwarsa.
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kel }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const nama = `Kedaluwarsa ${Date.now().toString().slice(-6)} (UJI E2E)`;
  const { data: d, error } = await admin
    .from("tr_discharge")
    .insert({
      nik: `3578${(Date.now() + 7).toString().slice(-12)}`, nama_ibu: nama, alamat_lengkap: "Jl. Uji Kedaluwarsa No. 2",
      kelurahan_id: kel!.id, no_whatsapp_ibu: "+6281200002222", diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka perineum", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
      jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10), faskes_kunjungan_ulang: "PUSKESMAS",
      rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date(Date.now() - 10 * 86400e3).toISOString(),
    })
    .select("id, token_kunjungan")
    .single();
  expect(error).toBeNull();
  const token = d!.token_kunjungan as string;

  // Tanpa login: halaman & API menolak.
  await page.goto(`/visit/${token}`);
  await expect(page.getByText("Tautan ini sudah tidak berlaku")).toBeVisible();
  const besokWib = new Date(Date.now() + 86400e3).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const r = await request.post("/api/v1/visit/submit", {
    data: { token_kunjungan: token, suhu_tubuh: 36.6, perdarahan_abnormal: false, nyeri_perut_hebat: false, luka_berbau_infeksi: false, pusing_muntah_lemas: false, status_hasil: "BAIK", hasil_anamnesis: "Tidak ada keluhan", hasil_pemeriksaan: "TFU baik, lochea normal", tata_laksana: "Edukasi tanda bahaya", konfirmasi_jadwal_kontrol: besokWib },
  });
  expect(r.status()).toBe(410);

  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ catatan_kebidanan: "plaintext lama (UJI E2E)" })), `sinifa:draf-kunjungan:${token}`);
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ catatan_kebidanan: "plaintext token lain (UJI E2E)" })), "sinifa:draf-kunjungan:token-lain-uji");
  // Masuk lewat tombol di halaman itu: kembali ke form yang sama dan laporan diterima.
  await page.getByRole("link", { name: "Masuk untuk mengisi laporan" }).click();
  await page.getByLabel("Email").fill("bidan.gundih@uji.test");
  await page.locator('input[name="password"]').fill(process.env.AKUN_UJI_PASSWORD!);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(new RegExp(`/visit/${token}$`), { timeout: 60_000 });
  expect(await page.evaluate((k) => localStorage.getItem(k), `sinifa:draf-kunjungan:${token}`)).toBeNull();
  expect(await page.evaluate((k) => localStorage.getItem(k), "sinifa:draf-kunjungan:token-lain-uji")).toBeNull();
  await page.getByLabel("Suhu tubuh (°C)").fill("36.6");
  await page.getByText("Baik", { exact: true }).click();
  await page.getByLabel("Hasil anamnesis").fill("Tidak ada keluhan (UJI E2E)");
  await page.getByLabel("Hasil pemeriksaan").fill("Pemeriksaan umum baik (UJI E2E)");
  await page.getByLabel("Tata laksana").fill("Edukasi tanda bahaya (UJI E2E)");
  await page.getByLabel("Catatan lain").fill("Catatan lama uji (UJI E2E)");
  await page.reload();
  await expect(page.getByLabel("Hasil anamnesis")).toHaveValue("Tidak ada keluhan (UJI E2E)");
  await page.getByRole("button", { name: "Simpan laporan kunjungan" }).click();
  await page.getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Laporan terkirim")).toBeVisible();
  const sisaStorage = await page.evaluate(() => ({
    sesi: Object.values(sessionStorage).join(" "),
    lokal: Object.values(localStorage).join(" "),
    kunciDrafLokal: Object.keys(localStorage).filter((k) => k.includes("draf-kunjungan")),
  }));
  expect(sisaStorage.sesi).not.toContain("Tidak ada keluhan");
  expect(sisaStorage.lokal).not.toContain("Tidak ada keluhan");
  expect(sisaStorage.lokal).not.toContain("Pemeriksaan umum baik");
  expect(sisaStorage.kunciDrafLokal).toEqual([]);

  const { data: hasil } = await admin.from("tr_discharge").select("status_kunjungan, status_kesehatan").eq("token_kunjungan", token).single();
  expect(hasil!.status_kunjungan).toBe("VISITED_LATE");
  expect(hasil!.status_kesehatan).toBe("SEHAT");

  const { data: hv } = await admin
    .from("tr_home_visit")
    .select("hasil_anamnesis, hasil_pemeriksaan, tata_laksana, catatan_kebidanan")
    .eq("discharge_id", d!.id)
    .single();
  expect(hv!.hasil_anamnesis).toBeTruthy();
  expect(hv!.hasil_anamnesis).not.toContain("Tidak ada keluhan");
  expect(hv!.hasil_pemeriksaan).toBeTruthy();
  expect(hv!.hasil_pemeriksaan).not.toContain("Pemeriksaan umum baik");
  expect(hv!.tata_laksana).toBeTruthy();
  expect(hv!.tata_laksana).not.toContain("Edukasi tanda bahaya");
  expect(hv!.catatan_kebidanan).toBeTruthy();
  expect(hv!.catatan_kebidanan).not.toContain("Catatan lama uji");
  const { count: alertCount } = await admin
    .from("tr_emergency_alert")
    .select("id", { count: "exact", head: true })
    .eq("discharge_id", d!.id);
  expect(alertCount ?? 0).toBe(0);
});

test("form buat akun: sandi yang ditampilkan tidak masuk sessionStorage dan isian lain pulih setelah error", async ({ page }) => {
  await masuk(page, "dinkes@uji.test");
  await page.goto("/admin");
  const formAkun = page.locator("form").filter({ has: page.getByRole("button", { name: "Buat akun" }) });
  await formAkun.getByLabel("Nama lengkap").fill("Uji Sandi (UJI E2E)");
  await formAkun.getByLabel("Email").fill("dinkes@uji.test");
  await formAkun.getByLabel("WhatsApp").fill("08110009999");
  await formAkun.getByLabel("Role").selectOption("SUPERADMIN_DINKES");
  const puskesmas = formAkun.getByRole("combobox", { name: /Puskesmas/ });
  await puskesmas.click();
  await puskesmas.fill("Gundih");
  await page.locator('[role="option"]', { hasText: "Gundih" }).first().click();
  const sandi = formAkun.getByLabel("Kata sandi awal");
  await sandi.fill("SandiUjiE2E1!");
  await formAkun.getByRole("button", { name: "Tampilkan kata sandi" }).click();
  await expect(sandi).toHaveAttribute("type", "text");
  const pilihanSebelum = await page.getByRole("combobox", { name: /Puskesmas/ }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  await page.getByRole("button", { name: "Buat akun" }).click();
  await expect(page).toHaveURL(/\/admin\?error=/);
  const tersimpan = await page.evaluate(() => Object.values(sessionStorage).join(" "));
  expect(tersimpan).not.toContain("SandiUjiE2E1!");
  await expect(formAkun.getByLabel("Nama lengkap")).toHaveValue("Uji Sandi (UJI E2E)");
  await expect(formAkun.getByLabel("Role")).toHaveValue("SUPERADMIN_DINKES");
  await expect(formAkun.getByRole("combobox", { name: /Puskesmas/ })).toHaveValue(/Gundih/);
  await expect(sandi).toHaveValue("");
  expect(await page.evaluate(() => sessionStorage.getItem("sinifa:isian-form:admin-buat-akun"))).toBeNull();
  const pilihanSesudah = await page.getByRole("combobox", { name: /Puskesmas/ }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(pilihanSesudah.slice(1)).toEqual(pilihanSebelum.slice(1));
  await sandi.fill("SandiUjiE2E1!");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await expect(page).toHaveURL(/\/admin\?error=/);
  await expect(sandi).toHaveValue("");
  await expect(formAkun.getByLabel("Nama lengkap")).toHaveValue("Uji Sandi (UJI E2E)");
});

test("form buat akun: pop-up berhasil muncul, formulir kosong lagi, dan akun baru bisa masuk", async ({ page }) => {
  const email = `sukses${Date.now()}@uji.test`;
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  try {
    await masuk(page, "dinkes@uji.test");
    await page.goto("/admin");
    const formAkun = page.locator("form").filter({ has: page.getByRole("button", { name: "Buat akun" }) });
    await formAkun.getByLabel("Nama lengkap").fill("Uji Sukses (UJI E2E)");
    await formAkun.getByLabel("Email").fill(email);
    await formAkun.getByLabel("WhatsApp").fill("08110009888");
    await formAkun.getByLabel("Role").selectOption("BIDAN_KOORDINATOR");
    const puskesmas = formAkun.getByRole("combobox", { name: /Puskesmas/ });
    await puskesmas.click();
    await puskesmas.fill("Gundih");
    await page.locator('[role="option"]', { hasText: "Gundih" }).first().click();
    await formAkun.getByLabel("Kata sandi awal").fill("SandiSukses1!");
    await formAkun.getByRole("button", { name: "Tampilkan kata sandi" }).click();
    await page.getByRole("button", { name: "Buat akun" }).click();
    const popup = page.getByRole("dialog", { name: "Akun berhasil dibuat" });
    await expect(popup).toContainText("Uji Sukses (UJI E2E)");
    await expect(popup).toBeInViewport({ ratio: 1 });
    await popup.getByRole("button", { name: "Oke" }).click();
    await expect(popup).toHaveCount(0);
    await expect(page).not.toHaveURL(/ok=/);
    await expect(formAkun.getByLabel("Nama lengkap")).toHaveValue("");
    await expect(puskesmas).toHaveValue("");
    await expect(formAkun.getByLabel("Kata sandi awal")).toHaveValue("");
    expect(await page.evaluate(() => sessionStorage.getItem("sinifa:isian-form:admin-buat-akun"))).toBeNull();
    await expect(page.locator("table").first().getByRole("row", { name: /Baru\s*Uji Sukses/ })).toBeVisible();

    // Email yang sama ditolak dengan alasan yang jelas, dan isiannya tetap ada.
    await formAkun.getByLabel("Nama lengkap").fill("Uji Dobel (UJI E2E)");
    await formAkun.getByLabel("Email").fill(email);
    await formAkun.getByLabel("WhatsApp").fill("08110009777");
    await formAkun.getByLabel("Role").selectOption("SUPERADMIN_DINKES");
    await formAkun.getByLabel("Kata sandi awal").fill("SandiSukses2!");
    await page.getByRole("button", { name: "Buat akun" }).click();
    const galat = formAkun.getByRole("alert");
    await expect(galat).toContainText("Email ini sudah dipakai akun lain.");
    await expect(galat).toBeInViewport({ ratio: 1 });
    await expect(formAkun.getByLabel("Nama lengkap")).toHaveValue("Uji Dobel (UJI E2E)");

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.locator('input[name="password"]').fill("SandiSukses1!");
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  } finally {
    const { data: list } = await admin.auth.admin.listUsers();
    const target = list.users.find((u) => u.email === email);
    if (target) {
      await admin.from("users").delete().eq("id", target.id);
      await admin.auth.admin.deleteUser(target.id);
    }
  }
});

test("form master: isian pulih setelah server menolak perubahan tidak valid", async ({ page }) => {
  await masuk(page, "dinkes@uji.test");
  await page.goto("/admin/master");
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  const modal = page.getByRole("dialog", { name: "Edit Puskesmas" });
  await modal.locator('input[name="nama_puskesmas"]').fill("A");
  await modal.locator('input[name="kecamatan"]').fill("Kecamatan Uji E2E");
  await modal.locator('input[name="no_telp_operasional"]').fill("0811222333");
  await modal.getByRole("button", { name: "Simpan" }).click();
  await expect(modal.getByRole("alert")).toBeVisible();
  await expect(modal.locator('input[name="nama_puskesmas"]')).toHaveValue("A");
  await expect(modal.locator('input[name="kecamatan"]')).toHaveValue("Kecamatan Uji E2E");
  await expect(modal.locator('input[name="no_telp_operasional"]')).toHaveValue("0811222333");

  // Modalnya dirty: Batal memicu modal konfirmasi nested.
  await modal.getByRole("button", { name: "Batal" }).click();
  const buang = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await expect(buang).toBeVisible();
  await expect(buang.getByRole("button", { name: "Buang perubahan" })).toBeFocused();
  await buang.getByRole("button", { name: "Buang perubahan" }).click();
  await expect(modal).toBeHidden();

  // Pagination klien tabel master: 35 kelurahan -> 20 + 15.
  const kelurahan = page.locator("section").filter({ has: page.getByRole("heading", { name: "Kelurahan", exact: true }) });
  await expect(kelurahan.getByText("1–20 dari 35")).toBeVisible();
  await kelurahan.getByRole("button", { name: "Berikutnya" }).click();
  await expect(kelurahan.getByText("21–35 dari 35")).toBeVisible();

  // Search/filter/Hapus filter/reset halaman di ketiga tabel master.
  await kelurahan.getByPlaceholder("Cari kelurahan, kecamatan, atau Puskesmas").fill("Gundih");
  await expect(kelurahan.getByText("2 data", { exact: true })).toBeVisible();
  await expect(kelurahan.getByText("1–2 dari 2")).toBeVisible();
  await kelurahan.getByRole("button", { name: "Hapus filter" }).click();
  await expect(kelurahan.getByText("1–20 dari 35")).toBeVisible();

  const puskesmasPanel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Puskesmas", exact: true }) });
  await puskesmasPanel.getByPlaceholder("Cari nama, kecamatan, atau telepon").fill("Gundih");
  await expect(puskesmasPanel.getByText("1 data", { exact: true })).toBeVisible();
  await puskesmasPanel.getByLabel("Filter kecamatan").selectOption("Bubutan");
  await expect(puskesmasPanel.getByText("1 data", { exact: true })).toBeVisible();
  await puskesmasPanel.getByRole("button", { name: "Hapus filter" }).click();
  await expect(puskesmasPanel.getByText("16 data", { exact: true })).toBeVisible();

  const rsPanel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Rumah sakit", exact: true }) });
  await rsPanel.getByPlaceholder("Cari nama, tipe, kecamatan, atau alamat").fill("Soetomo");
  await expect(rsPanel.getByText("1 data", { exact: true })).toBeVisible();
  const opsiKecamatanRs = await rsPanel.getByLabel("Filter kecamatan").locator("option").nth(1).getAttribute("value");
  if (opsiKecamatanRs) await rsPanel.getByLabel("Filter kecamatan").selectOption(opsiKecamatanRs);
  await rsPanel.getByRole("button", { name: "Hapus filter" }).click();
  await expect(rsPanel.getByText("15 data", { exact: true })).toBeVisible();

  const pilihanPuskesmas = await kelurahan.getByLabel("Filter puskesmas").locator("option", { hasText: "Gundih" }).first().getAttribute("value");
  if (pilihanPuskesmas) await kelurahan.getByLabel("Filter puskesmas").selectOption(pilihanPuskesmas);
  await kelurahan.getByRole("button", { name: "Hapus filter" }).click();
  await expect(kelurahan.getByText("35 data", { exact: true })).toBeVisible();

  // Simpan perubahan master lewat modal dan lihat hasil revalidate.
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: puskesmas } = await admin.from("m_puskesmas").select("id, no_telp_operasional").order("nama_puskesmas").limit(1).single();
  try {
    await page.goto("/admin/master");
    await page.getByRole("button", { name: "Edit", exact: true }).first().click();
    const modalEdit = page.getByRole("dialog", { name: "Edit Puskesmas" });
    await modalEdit.locator('input[name="no_telp_operasional"]').fill("0811999888");
    await modalEdit.getByRole("button", { name: "Simpan" }).click();
    await expect(modalEdit).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Puskesmas diperbarui.");
    await expect(page.locator("table").first().getByText("0811999888")).toBeVisible();
  } finally {
    await admin.from("m_puskesmas").update({ no_telp_operasional: puskesmas!.no_telp_operasional }).eq("id", puskesmas!.id);
  }
});

test("API kunjungan menolak payload tanpa field asuhan wajib dan yang melebihi 1000 karakter", async ({ request }) => {
  const dasar = {
    token_kunjungan: "0".repeat(64),
    suhu_tubuh: 36.6,
    perdarahan_abnormal: false,
    nyeri_perut_hebat: false,
    luka_berbau_infeksi: false,
    pusing_muntah_lemas: false,
    status_hasil: "BAIK",
    konfirmasi_jadwal_kontrol: new Date(Date.now() + 86400e3).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }),
  };
  const tanpaField = await request.post("/api/v1/visit/submit", { data: dasar });
  expect(tanpaField.status()).toBe(422);
  const kepanjangan = await request.post("/api/v1/visit/submit", {
    data: { ...dasar, hasil_anamnesis: "a".repeat(1001), hasil_pemeriksaan: "baik", tata_laksana: "baik" },
  });
  expect(kepanjangan.status()).toBe(422);
});

test("Riwayat: Bidan RS diarahkan ke dashboard; Bikor, Kapus, Dinkes, dan Bidan Kelurahan dapat membuka dan memfilter", async ({ page }) => {
  await masuk(page, "bidan.rs@uji.test");
  await page.goto("/dashboard/riwayat");
  await expect(page).toHaveURL(/\/dashboard$/);
  await masuk(page, "bikor.gundih@uji.test");
  await page.goto("/dashboard/riwayat");
  await expect(page.getByRole("heading", { name: "Riwayat aktivitas bidan" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bidan Kelurahan Gundih" })).toBeVisible();
  await page.getByLabel("Status kesehatan").selectOption("SEHAT");
  await expect(page).toHaveURL(/status_kesehatan=SEHAT/);
  await expect(page.getByRole("heading", { name: "Riwayat aktivitas bidan" })).toBeVisible();
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: bikor } = await admin.from("users").select("puskesmas_id").eq("email", "bikor.gundih@uji.test").single();
  const { data: luar } = await admin.from("m_kelurahan").select("id").neq("puskesmas_id", bikor!.puskesmas_id).limit(1).maybeSingle();
  if (luar) {
    await page.goto(`/dashboard/riwayat?kelurahan_id=${luar.id}`);
    await expect(page.getByText("Belum ada aktivitas")).toBeVisible();
  }
  for (const email of ["kapus.gundih@uji.test", "dinkes@uji.test"]) {
    await masuk(page, email);
    await page.goto("/dashboard/riwayat");
    await expect(page.getByRole("heading", { name: "Riwayat aktivitas bidan" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Bidan Kelurahan Gundih" })).toBeVisible();
  }
  await masuk(page, "bidan.gundih@uji.test");
  await page.goto("/dashboard/riwayat");
  await expect(page.getByRole("heading", { name: "Bidan Kelurahan Gundih" })).toBeVisible();
  const { data: diri } = await admin.from("users").select("id").eq("email", "bidan.gundih@uji.test").single();
  const { data: bidanLain } = await admin
    .from("users")
    .select("nama_lengkap")
    .eq("role", "BIDAN_KELURAHAN")
    .neq("id", diri!.id)
    .limit(1)
    .maybeSingle();
  if (bidanLain) {
    await expect(page.getByRole("heading", { name: bidanLain.nama_lengkap as string })).toHaveCount(0);
  }
  const { data: profilBikel } = await admin.from("users").select("kelurahan_id").eq("email", "bidan.gundih@uji.test").single();
  const { data: kelLain } = await admin
    .from("m_kelurahan")
    .select("id")
    .neq("id", profilBikel!.kelurahan_id)
    .limit(1)
    .maybeSingle();
  if (kelLain) {
    await page.goto(`/dashboard/riwayat?kelurahan_id=${kelLain.id}`);
    await expect(page.getByText("Belum ada aktivitas")).toBeVisible();
  }
});

// Puskesmas Mojo dipakai karena akun uji hanya ada di Gundih, sehingga tidak ada bidan lain yang ikut.
test("Penugasan: bidan kelurahan ibu dulu, lalu bidan lain se-puskesmas, lalu kosong", async () => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: kel } = await admin.from("m_kelurahan").select("id, nama_kelurahan, puskesmas_id").in("nama_kelurahan", ["Mojo", "Airlangga", "Gubeng"]);
  const idKel = (nama: string) => kel!.find((k) => k.nama_kelurahan === nama)!.id as string;
  const { count } = await admin.from("users").select("id", { count: "exact", head: true }).eq("role", "BIDAN_KELURAHAN").eq("is_active", true).in("kelurahan_id", kel!.map((k) => k.id));
  test.skip(!!count, "Puskesmas Mojo sudah punya bidan kelurahan di database ini");

  const { data: rs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  const cap = Date.now();
  const idBidan: string[] = [];
  let n = 0;
  let idTerakhir = "";
  const buatBidan = async (kelurahan: string) => {
    const email = `tugas${kelurahan.toLowerCase()}${idBidan.length}${cap}@uji.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
    expect(error).toBeNull();
    const id = data.user!.id;
    idBidan.push(id);
    const { error: e } = await admin.from("users").insert({ id, email, nama_lengkap: `Bidan ${kelurahan} (UJI E2E)`, no_whatsapp: `+62811000088${idBidan.length}0`, role: "BIDAN_KELURAHAN", kelurahan_id: idKel(kelurahan) });
    expect(e).toBeNull();
    return id;
  };
  const pulangkan = async (kelurahan: string) => {
    const { data, error } = await admin.from("tr_discharge").insert({
      nik: `3576${String(cap).slice(-9)}${String(n++).padStart(3, "0")}`, nama_ibu: `Uji Penugasan ${n} (UJI E2E)`, kelurahan_id: idKel(kelurahan),
      alamat_lengkap: "Jl. Uji Penugasan", no_whatsapp_ibu: "+6281200004444", diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka", rekomendasi_perawatan_rumah: "Jaga kebersihan luka", jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10),
      faskes_kunjungan_ulang: "PUSKESMAS", rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date().toISOString(),
    }).select("id, bidan_kelurahan_id").single();
    expect(error).toBeNull();
    idTerakhir = data!.id as string;
    return data!.bidan_kelurahan_id as string | null;
  };
  const dinkes = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error: errMasuk } = await dinkes.auth.signInWithPassword({ email: "dinkes@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
  expect(errMasuk).toBeNull();
  const pindahkan = async (id: string, kelurahan: string) => {
    const { data, error } = await dinkes.rpc("ubah_data_ibu", { p_id: id, p_alasan: "Uji pindah kelurahan", p_data: { kelurahan_id: idKel(kelurahan) } });
    expect(error).toBeNull();
    return (data as { bidan_kelurahan_id: string | null }).bidan_kelurahan_id;
  };

  try {
    expect(await pulangkan("Mojo")).toBeNull();
    const mojo = await buatBidan("Mojo");
    const airlangga = await buatBidan("Airlangga");
    // Selalu ke bidan kelurahannya sendiri, walau bidan lain belum pernah mendapat pasien.
    for (let i = 0; i < 3; i++) expect(await pulangkan("Mojo")).toBe(mojo);
    expect(await pulangkan("Airlangga")).toBe(airlangga);
    // Gubeng belum punya bidan: bergiliran di antara bidan lain se-puskesmas.
    expect([await pulangkan("Gubeng"), await pulangkan("Gubeng")].sort()).toEqual([mojo, airlangga].sort());
    // Ubah kelurahan: ke bidan kelurahan baru; bila belum ada, bidan yang sekarang dipertahankan.
    const ibu = idTerakhir;
    expect(await pindahkan(ibu, "Mojo")).toBe(mojo);
    expect(await pindahkan(ibu, "Gubeng")).toBe(mojo);
    expect(await pindahkan(ibu, "Airlangga")).toBe(airlangga);
    // Dua bidan di satu kelurahan: bergiliran di antara mereka saja.
    const mojo2 = await buatBidan("Mojo");
    expect([await pulangkan("Mojo"), await pulangkan("Mojo")].sort()).toEqual([mojo, mojo2].sort());
    await admin.from("users").update({ is_active: false }).eq("id", mojo2);
    // Bidan Mojo nonaktif: digantikan bidan lain, tidak menggantung.
    await admin.from("users").update({ is_active: false }).eq("id", mojo);
    expect(await pulangkan("Mojo")).toBe(airlangga);
  } finally {
    await admin.from("tr_discharge").delete().like("nama_ibu", "Uji Penugasan%");
    for (const id of idBidan) {
      await admin.from("users").delete().eq("id", id);
      await admin.auth.admin.deleteUser(id);
    }
  }
});

test("Riwayat: bidan dengan aktivitas lebih lama dari 500 baris terbaru tetap tampil", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: bikelList } = await admin.from("users").select("id, nama_lengkap, kelurahan_id").eq("role", "BIDAN_KELURAHAN").limit(1);
  const bikelA = bikelList![0]!;
  const emailB = `riwayatb${Date.now()}@uji.test`;
  const { data: authB, error: errAuthB } = await admin.auth.admin.createUser({ email: emailB, password: "SandiRiwayatB1!", email_confirm: true });
  expect(errAuthB).toBeNull();
  const { data: kelA } = await admin.from("m_kelurahan").select("puskesmas_id").eq("id", bikelA!.kelurahan_id).single();
  const { data: kelB } = await admin.from("m_kelurahan").select("id").neq("puskesmas_id", kelA!.puskesmas_id).eq("aktif", true).limit(1).maybeSingle();
  expect(kelB).toBeTruthy();
  const bikelB = { id: authB!.user!.id, nama_lengkap: "Bidan Uji Riwayat B (UJI E2E)", kelurahan_id: kelB!.id };
  const { data: rs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  try {
  const { error: errB } = await admin.from("users").insert({ id: bikelB.id, nama_lengkap: bikelB.nama_lengkap, email: emailB, no_whatsapp: "+6281100009999", role: "BIDAN_KELURAHAN", kelurahan_id: bikelB.kelurahan_id });
  expect(errB).toBeNull();
  const dasar = {
    alamat_lengkap: "Jl. Uji Riwayat No. 1", no_whatsapp_ibu: "+6281200003333",
    diagnosis_sebelum_pulang: "Post partum normal", diagnosis_perawatan: "Perawatan luka perineum",
    rekomendasi_perawatan_rumah: "Jaga kebersihan luka", jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10),
    faskes_kunjungan_ulang: "PUSKESMAS", rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id,
  };
  const acuan = Date.now();
  const suffix = String(acuan).slice(-8);
  const barisA = Array.from({ length: 500 }, (_, i) => ({
    ...dasar, nik: `3578${suffix}${String(i).padStart(4, "0")}`,
    nama_ibu: `Uji Riwayat A ${i} (UJI E2E)`, kelurahan_id: bikelA!.kelurahan_id, bidan_kelurahan_id: bikelA!.id,
    waktu_krs: new Date(acuan - i * 60_000).toISOString(),
  }));
  const { error } = await admin.from("tr_discharge").insert([
    ...barisA,
    { ...dasar, nik: `3578${suffix}9999`, nama_ibu: "Uji Riwayat B (UJI E2E)", kelurahan_id: bikelB!.kelurahan_id, bidan_kelurahan_id: bikelB!.id, waktu_krs: new Date(acuan - 600 * 60_000).toISOString() },
  ]);
  expect(error).toBeNull();
  await masuk(page, "dinkes@uji.test");
  await page.goto("/dashboard/riwayat");
  await expect(page.getByRole("heading", { name: bikelA!.nama_lengkap as string })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { name: bikelB!.nama_lengkap as string })).toBeVisible({ timeout: 60_000 });
  } finally {
    await admin.from("tr_discharge").delete().like("nama_ibu", "Uji Riwayat%");
    await admin.from("users").delete().eq("email", emailB);
    await admin.auth.admin.deleteUser(authB!.user!.id);
  }
});

test("Detail pasien: laporan lama dengan field asuhan NULL tetap tampil aman", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kel }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const nama = `Laporan Lama ${Date.now().toString().slice(-6)} (UJI E2E)`;
  const { data: d, error } = await admin
    .from("tr_discharge")
    .insert({
      nik: `3578${(Date.now() + 11).toString().slice(-12)}`, nama_ibu: nama, alamat_lengkap: "Jl. Uji Laporan Lama No. 1",
      kelurahan_id: kel!.id, no_whatsapp_ibu: "+6281200004444", diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka perineum", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
      jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10), faskes_kunjungan_ulang: "PUSKESMAS",
      rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date(Date.now() - 3600e3).toISOString(),
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  const { error: errVisit } = await admin.from("tr_home_visit").insert({
    discharge_id: d!.id, suhu_tubuh: 36.6, status_hasil: "BAIK",
    konfirmasi_jadwal_kontrol: new Date().toISOString().slice(0, 10),
  });
  expect(errVisit).toBeNull();
  await masuk(page, "dinkes@uji.test");
  await page.goto(`/dashboard/pasien/${d!.id}`);
  await expect(page.getByRole("heading", { name: nama })).toBeVisible();
  await expect(page.getByText("Riwayat kunjungan & wilayah")).toHaveCount(0);
});

test("Koreksi kelurahan setelah kunjungan: hanya Superadmin, laporan dan token tetap, tanpa WA penugasan baru", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kelAsal }, { data: kelTujuan }, { data: rs }, { data: bidanAsal }] = await Promise.all([
    admin.from("m_kelurahan").select("id, puskesmas_id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("m_kelurahan").select("id, puskesmas_id").eq("nama_kelurahan", "Sidotopo Wetan").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
    admin.from("users").select("id, nama_lengkap").eq("email", "bidan.gundih@uji.test").single(),
  ]);
  const cap = Date.now();
  const emailTarget = `bidan.target${cap}@uji.test`;
  const { data: authTarget, error: errAuthTarget } = await admin.auth.admin.createUser({
    email: emailTarget,
    password: process.env.AKUN_UJI_PASSWORD!,
    email_confirm: true,
  });
  expect(errAuthTarget).toBeNull();
  const idTarget = authTarget!.user!.id;
  const namaUji = `Koreksi Setelah Kunjungan ${String(cap).slice(-6)} (UJI E2E)`;
  let idPasienUji = "";
  try {
    const { error: errUser } = await admin.from("users").insert({
      id: idTarget,
      email: emailTarget,
      nama_lengkap: "Bidan Sidotopo Wetan (UJI E2E)",
      no_whatsapp: `+6281100007${String(cap).slice(-5)}`,
      role: "BIDAN_KELURAHAN",
      kelurahan_id: kelTujuan!.id,
    });
    expect(errUser).toBeNull();
    const { data: d, error: errPasien } = await admin
      .from("tr_discharge")
      .insert({
        nik: `3578${String(cap).slice(-12)}`,
        nama_ibu: namaUji,
        alamat_lengkap: "Jl. Uji Koreksi No. 1",
        kelurahan_id: kelAsal!.id,
        no_whatsapp_ibu: "+6281200005555",
        diagnosis_sebelum_pulang: "Post partum normal",
        diagnosis_perawatan: "Perawatan luka perineum",
        rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
        jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10),
        faskes_kunjungan_ulang: "PUSKESMAS",
        rs_asal_id: rs!.rumah_sakit_id,
        bidan_rs_id: rs!.id,
        waktu_krs: new Date().toISOString(),
      })
      .select("id, token_kunjungan, puskesmas_id, bidan_kelurahan_id")
      .single();
    expect(errPasien).toBeNull();
    idPasienUji = d!.id as string;
    expect(d!.puskesmas_id).toBe(kelAsal!.puskesmas_id);
    expect(d!.bidan_kelurahan_id).toBe(bidanAsal!.id);

    const { data: visit, error: errVisit } = await admin
      .from("tr_home_visit")
      .insert({
        discharge_id: idPasienUji,
        bidan_pelaksana_id: bidanAsal!.id,
        suhu_tubuh: 36.6,
        status_hasil: "BAIK",
        konfirmasi_jadwal_kontrol: new Date().toISOString().slice(0, 10),
      })
      .select("id, bidan_pelaksana_id")
      .single();
    expect(errVisit).toBeNull();

    const kapus = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { error: errMasukKapus } = await kapus.auth.signInWithPassword({ email: "kapus.gundih@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
    expect(errMasukKapus).toBeNull();
    const { error: errKapus } = await kapus.rpc("ubah_data_ibu", {
      p_id: idPasienUji,
      p_alasan: "Uji koreksi setelah kunjungan",
      p_data: { kelurahan_id: kelTujuan!.id },
    });
    expect(errKapus?.message).toContain("Kelurahan tidak dapat diubah setelah laporan kunjungan masuk.");

    await masuk(page, "dinkes@uji.test");
    await page.goto(`/dashboard/pasien/${idPasienUji}`);
    await expect(page.getByLabel("Kelurahan")).toBeEnabled();
    await pilihCari(page, "Kelurahan", "Sidotopo Wetan");
    await page.getByLabel("Alasan perubahan").fill("Koreksi kelurahan setelah crosscheck bidan");
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(page).toHaveURL(/pesan=edit-ok/, { timeout: 60_000 });

    const panelRiwayat = page.locator("details", { hasText: "Riwayat kunjungan & wilayah" });
    await expect(panelRiwayat).toBeVisible();
    await expect(panelRiwayat.getByText("Dikoreksi", { exact: true })).toBeVisible();
    await expect(panelRiwayat.getByText("Kunjungan rumah selesai")).toBeVisible();
    await expect(panelRiwayat.getByText("Tepat waktu (≤ 48 jam)")).toBeVisible();
    await expect(panelRiwayat.getByText(bidanAsal!.nama_lengkap)).toBeVisible();
    await expect(panelRiwayat.getByText("Kel. Gundih → Kel. Sidotopo Wetan")).toBeVisible();
    await expect(panelRiwayat.getByText("Puskesmas Gundih → Puskesmas Sidotopo Wetan")).toBeVisible();
    await expect(panelRiwayat.getByText(/Koreksi kelurahan setelah crosscheck bidan/)).toBeVisible();

    const { data: sesudah } = await admin
      .from("tr_discharge")
      .select("kelurahan_id, puskesmas_id, bidan_kelurahan_id, token_kunjungan")
      .eq("id", idPasienUji)
      .single();
    expect(sesudah!.kelurahan_id).toBe(kelTujuan!.id);
    expect(sesudah!.puskesmas_id).toBe(kelTujuan!.puskesmas_id);
    expect(sesudah!.bidan_kelurahan_id).toBe(idTarget);
    expect(sesudah!.token_kunjungan).toBe(d!.token_kunjungan);

    const { data: visitSesudah } = await admin.from("tr_home_visit").select("bidan_pelaksana_id").eq("id", visit!.id).single();
    expect(visitSesudah!.bidan_pelaksana_id).toBe(bidanAsal!.id);

    const { count: jumlahWa } = await admin
      .from("log_notifikasi_wa")
      .select("id", { count: "exact", head: true })
      .eq("discharge_id", idPasienUji);
    expect(jumlahWa).toBe(0);

    const { data: audit } = await admin
      .from("log_audit_admin")
      .select("detail")
      .eq("target_id", idPasienUji)
      .eq("aksi", "ubah_data_ibu")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    expect(audit?.detail).toMatchObject({ setelah_kunjungan: true, kelurahan_lama: kelAsal!.id, kelurahan_baru: kelTujuan!.id });

    const targetClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { error: errTargetLogin } = await targetClient.auth.signInWithPassword({ email: emailTarget, password: process.env.AKUN_UJI_PASSWORD! });
    expect(errTargetLogin).toBeNull();
    const { data: riwayatTarget, error: errRiwayatTarget } = await targetClient.rpc("riwayat_koreksi_pasien", { p_id: idPasienUji });
    expect(errRiwayatTarget).toBeNull();
    expect(riwayatTarget).toHaveLength(1);
    expect(riwayatTarget[0]).toMatchObject({
      kelurahan_lama_nama: "Gundih",
      kelurahan_baru_nama: "Sidotopo Wetan",
      puskesmas_lama_nama: "Puskesmas Gundih",
      puskesmas_baru_nama: "Puskesmas Sidotopo Wetan",
      lengkap: true,
      setelah_kunjungan: true,
    });
    const { error: errRiwayatKapus } = await kapus.rpc("riwayat_koreksi_pasien", { p_id: idPasienUji });
    expect(errRiwayatKapus?.message).toContain("Data pasien tidak dapat diakses.");

    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Semua data ibu nifas" })).toBeVisible();
    const cari = page.getByLabel("Cari ibu nifas");
    await cari.fill(namaUji);
    const baris = page.getByRole("row", { name: new RegExp(namaUji.replace(/[()]/g, "\\$&")) });
    await expect(baris).toBeVisible();
    await expect(baris).toContainText("Kel. Sidotopo Wetan · Puskesmas Sidotopo Wetan");
    await expect(baris).toContainText("Jl. Uji Koreksi No. 1");
    await cari.fill("Puskesmas Sidotopo Wetan");
    await expect(baris).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const kartu = page.locator("#data-pasien ul li").filter({ hasText: namaUji });
    await expect(kartu).toBeVisible();
    await expect(kartu).toContainText("Kel. Sidotopo Wetan · Puskesmas Sidotopo Wetan");
    await expect(kartu).toContainText("Jl. Uji Koreksi No. 1");
  } finally {
    if (idPasienUji) {
      await admin.from("log_notifikasi_wa").delete().eq("discharge_id", idPasienUji);
      await admin.from("log_audit_admin").delete().eq("target_id", idPasienUji);
      await admin.from("tr_discharge").delete().eq("id", idPasienUji);
    }
    await admin.from("users").delete().eq("id", idTarget);
    await admin.auth.admin.deleteUser(idTarget);
  }
});

test("Riwayat kunjungan menampilkan status terlambat", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kelAsal }, { data: kelTujuan }, { data: rs }, { data: bidanAsal }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Bubutan").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
    admin.from("users").select("id").eq("email", "bidan.gundih@uji.test").single(),
  ]);
  const cap = Date.now();
  const nama = `Riwayat Terlambat ${String(cap).slice(-6)} (UJI E2E)`;
  let idPasien = "";
  try {
    const { data: d, error } = await admin
      .from("tr_discharge")
      .insert({
        nik: `3578${String(cap + 3).slice(-12)}`,
        nama_ibu: nama,
        alamat_lengkap: "Jl. Uji Riwayat Terlambat No. 1",
        kelurahan_id: kelAsal!.id,
        no_whatsapp_ibu: "+6281200006666",
        diagnosis_sebelum_pulang: "Post partum normal",
        diagnosis_perawatan: "Perawatan luka perineum",
        rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
        jadwal_kunjungan_ulang: new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10),
        faskes_kunjungan_ulang: "PUSKESMAS",
        rs_asal_id: rs!.rumah_sakit_id,
        bidan_rs_id: rs!.id,
        waktu_krs: new Date(Date.now() - 60 * 3600e3).toISOString(),
      })
      .select("id, status_kunjungan")
      .single();
    expect(error).toBeNull();
    idPasien = d!.id as string;

    const { error: errVisit } = await admin.from("tr_home_visit").insert({
      discharge_id: idPasien,
      bidan_pelaksana_id: bidanAsal!.id,
      suhu_tubuh: 36.6,
      status_hasil: "BAIK",
      konfirmasi_jadwal_kontrol: new Date().toISOString().slice(0, 10),
    });
    expect(errVisit).toBeNull();
    const { data: status } = await admin.from("tr_discharge").select("status_kunjungan").eq("id", idPasien).single();
    expect(status!.status_kunjungan).toBe("VISITED_LATE");

    const dinkes = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { error: errLogin } = await dinkes.auth.signInWithPassword({ email: "dinkes@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
    expect(errLogin).toBeNull();
    const { error: errUbah } = await dinkes.rpc("ubah_data_ibu", {
      p_id: idPasien,
      p_alasan: "Uji koreksi setelah kunjungan terlambat",
      p_data: { kelurahan_id: kelTujuan!.id },
    });
    expect(errUbah).toBeNull();

    await masuk(page, "dinkes@uji.test");
    await page.goto(`/dashboard/pasien/${idPasien}`);
    const panel = page.locator("details", { hasText: "Riwayat kunjungan & wilayah" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Terlambat (> 48 jam)")).toBeVisible();
    await expect(panel.getByText("Kel. Gundih → Kel. Bubutan")).toBeVisible();
  } finally {
    if (idPasien) {
      await admin.from("log_audit_admin").delete().eq("target_id", idPasien);
      await admin.from("tr_discharge").delete().eq("id", idPasien);
    }
  }
});

test("Riwayat wilayah sebelum kunjungan tidak menyebut WA penugasan tidak dikirim ulang", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kelAsal }, { data: kelTujuan }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Bubutan").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const cap = Date.now();
  let idPasien = "";
  try {
    const { data: d, error } = await admin
      .from("tr_discharge")
      .insert({
        nik: `3578${String(cap + 5).slice(-12)}`,
        nama_ibu: `Riwayat Sebelum Kunjungan ${String(cap).slice(-6)} (UJI E2E)`,
        alamat_lengkap: "Jl. Uji Sebelum Kunjungan No. 1",
        kelurahan_id: kelAsal!.id,
        no_whatsapp_ibu: "+6281200005555",
        diagnosis_sebelum_pulang: "Post partum normal",
        diagnosis_perawatan: "Perawatan luka perineum",
        rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
        jadwal_kunjungan_ulang: new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10),
        faskes_kunjungan_ulang: "PUSKESMAS",
        rs_asal_id: rs!.rumah_sakit_id,
        bidan_rs_id: rs!.id,
        waktu_krs: new Date().toISOString(),
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    idPasien = d!.id as string;

    const dinkes = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { error: errLogin } = await dinkes.auth.signInWithPassword({ email: "dinkes@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
    expect(errLogin).toBeNull();
    const { error: errUbah } = await dinkes.rpc("ubah_data_ibu", {
      p_id: idPasien,
      p_alasan: "Uji koreksi sebelum kunjungan",
      p_data: { kelurahan_id: kelTujuan!.id },
    });
    expect(errUbah).toBeNull();

    await masuk(page, "dinkes@uji.test");
    await page.goto(`/dashboard/pasien/${idPasien}`);
    const panel = page.locator("details", { hasText: "Riwayat kunjungan & wilayah" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/Koreksi dilakukan sebelum kunjungan/)).toBeVisible();
    await expect(panel.getByText(/WA penugasan tidak dikirim ulang/)).toHaveCount(0);
  } finally {
    if (idPasien) {
      await admin.from("log_audit_admin").delete().eq("target_id", idPasien);
      await admin.from("tr_discharge").delete().eq("id", idPasien);
    }
  }
});

test("Riwayat: paginasi beban per bidan 20 baris dan reset halaman", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const suf = Date.now().toString().slice(-6);
  const ids: string[] = [];
  const { data: kel } = await admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single();
  const { data: rs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  const pasienIds: string[] = [];
  try {
    for (let i = 0; i < 21; i++) {
      const email = `pagin-riwayat-${suf}-${i}@uji.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
      expect(error).toBeNull();
      const id = data!.user!.id;
      ids.push(id);
      const { error: eInsert } = await admin.from("users").insert({
        id, nama_lengkap: `Bidan Pagin ${suf} ${String(i).padStart(2, "0")}`, email,
        no_whatsapp: `+62814${suf.slice(-4)}${String(i).padStart(2, "0")}`,
        role: "BIDAN_KELURAHAN", kelurahan_id: kel!.id, is_active: true,
      });
      expect(eInsert).toBeNull();
    }
    const { data: rows, error: eRows } = await admin.from("tr_discharge").insert(
      Array.from({ length: 21 }, (_, i) => ({
        nik: `3578${suf}${String(i).padStart(6, "0")}`.slice(0, 16),
        nama_ibu: `Pasien Beban ${String(i + 1).padStart(2, "0")} (UJI E2E)`,
        alamat_lengkap: `Jl. Beban No. ${i + 1}`,
        kelurahan_id: kel!.id,
        no_whatsapp_ibu: `+62815${suf.slice(-4)}${String(i).padStart(2, "0")}`,
        diagnosis_sebelum_pulang: "Post partum spontan",
        diagnosis_perawatan: "Observasi nifas",
        rekomendasi_perawatan_rumah: "Kontrol sesuai jadwal",
        jadwal_kunjungan_ulang: "2020-01-09",
        faskes_kunjungan_ulang: "PUSKESMAS",
        rs_asal_id: rs!.rumah_sakit_id,
        bidan_rs_id: rs!.id,
        waktu_krs: "2020-01-02T02:00:00.000Z",
      })),
    ).select("id");
    expect(eRows).toBeNull();
    for (const row of rows ?? []) pasienIds.push(row.id as string);
    for (let i = 0; i < pasienIds.length; i++) {
      const { error } = await admin.from("tr_discharge").update({ bidan_kelurahan_id: ids[i] }).eq("id", pasienIds[i]);
      expect(error).toBeNull();
    }

    await masuk(page, "dinkes@uji.test");
    await page.goto(`/dashboard/riwayat?mulai=2020-01-02&selesai=2020-01-02&kelurahan_id=${kel!.id}`);
    const beban = page.locator("section[aria-labelledby='judul-beban']");
    await expect(beban).toBeVisible();
    await expect(beban.locator("tbody tr")).toHaveCount(20);
    await expect(beban.getByText("1–20 dari 21")).toBeVisible();

    await beban.getByRole("link", { name: "Berikutnya" }).click();
    await expect(page).toHaveURL(/page_bidan=2/);
    await expect(beban.locator("tbody tr")).toHaveCount(1);
    await expect(beban.getByText("21–21 dari 21")).toBeVisible();

    await page.getByLabel("Status kunjungan").selectOption("PENDING");
    await expect(page).not.toHaveURL(/page_bidan=2/);
    await expect(beban.getByText("1–20 dari 21")).toBeVisible();
  } finally {
    if (pasienIds.length) {
      await admin.from("log_notifikasi_wa").delete().in("discharge_id", pasienIds);
      await admin.from("tr_discharge").delete().in("id", pasienIds);
    }
    for (const id of ids) {
      await admin.from("users").delete().eq("id", id);
      await admin.auth.admin.deleteUser(id);
    }
  }
});

test("Riwayat: parameter filter URL di luar opsi diabaikan dan rentang kosong tetap menampilkan pemilih bidan", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: semuaKel } = await admin.from("m_kelurahan").select("id, puskesmas_id").order("nama_kelurahan");
  const pkm = semuaKel?.[0]?.puskesmas_id;
  const kelLuar = semuaKel?.find((k) => k.puskesmas_id !== pkm);
  expect(pkm).toBeTruthy();
  expect(kelLuar).toBeTruthy();

  await masuk(page, "dinkes@uji.test");
  await page.goto("/dashboard/riwayat?puskesmas_id=bukan-uuid&status_kunjungan=PENDING");
  await expect(page.getByLabel("Puskesmas")).toHaveValue("");
  await expect(page.getByLabel("Kelurahan").locator("option", { hasText: "Gundih" })).toHaveCount(1);

  await page.goto(`/dashboard/riwayat?puskesmas_id=${pkm}&kelurahan_id=${kelLuar!.id}`);
  const pilihKel = page.getByLabel("Kelurahan");
  await expect(pilihKel).toHaveValue(kelLuar!.id);
  await expect(pilihKel.locator("option:checked")).toHaveText("Di luar cakupan");
  await expect(page.getByText(/Menampilkan:/)).toContainText("Di luar cakupan");

  await page.goto("/dashboard/riwayat?mulai=1999-01-01&selesai=1999-01-02");
  await expect(page.getByRole("heading", { name: "Rincian pasien" })).toBeVisible();
  await expect(page.getByLabel("Bidan")).toBeVisible();
});

test("Dashboard: Bidan Kelurahan melihat jumlah antrean milik rekan di puskesmasnya", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const cap = Date.now();
  const { data: diri } = await admin.from("users").select("id, kelurahan_id").eq("email", "bidan.gundih@uji.test").single();
  const { data: kel } = await admin.from("m_kelurahan").select("puskesmas_id").eq("id", diri!.kelurahan_id).single();
  const { data: rs } = await admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single();
  const emailRekan = `rekan-antrean-${cap}@uji.test`;
  const { data: authUser, error: eAuth } = await admin.auth.admin.createUser({ email: emailRekan, password: process.env.AKUN_UJI_PASSWORD!, email_confirm: true });
  expect(eAuth).toBeNull();
  const rekanId = authUser!.user!.id;
  const pasienIds: string[] = [];
  try {
    const { error: eUser } = await admin.from("users").insert({
      id: rekanId,
      nama_lengkap: `Bidan Rekan Antrean ${cap} (UJI E2E)`,
      email: emailRekan,
      no_whatsapp: `+62812${String(cap).slice(-8)}`,
      role: "BIDAN_KELURAHAN",
      kelurahan_id: diri!.kelurahan_id,
      is_active: true,
    });
    expect(eUser).toBeNull();

    const { data: d, error: ePasien } = await admin.from("tr_discharge").insert({
      nik: `3579${String(cap).slice(-12)}`,
      nama_ibu: `Antrean Rekan ${cap} (UJI E2E)`,
      alamat_lengkap: "Jl. Uji Antrean Rekan No. 1",
      kelurahan_id: diri!.kelurahan_id,
      no_whatsapp_ibu: "+6281200008888",
      diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka perineum",
      rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
      jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10),
      faskes_kunjungan_ulang: "PUSKESMAS",
      rs_asal_id: rs!.rumah_sakit_id,
      bidan_rs_id: rs!.id,
      waktu_krs: new Date().toISOString(),
    }).select("id").single();
    expect(ePasien).toBeNull();
    pasienIds.push(d!.id as string);
    const { error: eAssign } = await admin.from("tr_discharge").update({ bidan_kelurahan_id: rekanId }).eq("id", d!.id);
    expect(eAssign).toBeNull();

    const { count: total } = await admin
      .from("tr_discharge")
      .select("id", { count: "exact", head: true })
      .is("dihapus_pada", null)
      .in("status_kunjungan", ["PENDING", "NOT_VISITED"])
      .eq("puskesmas_id", kel!.puskesmas_id);
    const { count: sendiri } = await admin
      .from("tr_discharge")
      .select("id", { count: "exact", head: true })
      .is("dihapus_pada", null)
      .in("status_kunjungan", ["PENDING", "NOT_VISITED"])
      .eq("puskesmas_id", kel!.puskesmas_id)
      .eq("bidan_kelurahan_id", diri!.id);
    const milikRekan = (total ?? 0) - (sendiri ?? 0);
    expect(milikRekan).toBeGreaterThan(0);

    await masuk(page, "bidan.gundih@uji.test");
    await page.goto("/dashboard");
    await expect(page.getByText(`${milikRekan} ibu lain di puskesmas Anda sedang ditangani rekan bidan.`)).toBeVisible();
  } finally {
    if (pasienIds.length) {
      await admin.from("log_notifikasi_wa").delete().in("discharge_id", pasienIds);
      await admin.from("tr_discharge").delete().in("id", pasienIds);
    }
    await admin.from("users").delete().eq("id", rekanId);
    await admin.auth.admin.deleteUser(rekanId);
  }
});

test("Dashboard: antrean menunggu menampilkan kelurahan dan puskesmas", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kel }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const cap = Date.now();
  const nama = `Antrean Wilayah ${String(cap).slice(-6)} (UJI E2E)`;
  const { data: d, error } = await admin
    .from("tr_discharge")
    .insert({
      nik: `3578${String(cap + 7).slice(-12)}`,
      nama_ibu: nama,
      alamat_lengkap: "Jl. Uji Antrean Wilayah No. 1",
      kelurahan_id: kel!.id,
      no_whatsapp_ibu: "+6281200007777",
      diagnosis_sebelum_pulang: "Post partum normal",
      diagnosis_perawatan: "Perawatan luka perineum",
      rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
      jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10),
      faskes_kunjungan_ulang: "PUSKESMAS",
      rs_asal_id: rs!.rumah_sakit_id,
      bidan_rs_id: rs!.id,
      waktu_krs: new Date(Date.now() - 90 * 86400e3).toISOString(),
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  try {
    await masuk(page, "dinkes@uji.test");
    await expect(page.getByRole("heading", { name: "Menunggu kunjungan rumah" })).toBeVisible();
    const item = page.locator("li").filter({ hasText: nama }).first();
    await expect(item).toBeVisible();
    await expect(item).toContainText("Kel. Gundih · Puskesmas Gundih");
    await expect(item).toContainText("Jl. Uji Antrean Wilayah No. 1");
  } finally {
    await admin.from("tr_discharge").delete().eq("id", d!.id);
  }
});

// Data uji tidak boleh tertinggal di data demo: hapus pasien "(UJI E2E)" beserta antrean WA-nya.
test.afterAll(async () => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await admin.from("tr_discharge").select("id").like("nama_ibu", "%(UJI E2E)%");
  const id = (data ?? []).map((r) => r.id);
  if (!id.length) return;
  await admin.from("log_notifikasi_wa").delete().in("discharge_id", id);
  await admin.from("tr_discharge").delete().in("id", id);
});

test("Detail pasien: petunjuk mengikuti batas 48 jam dan peran", async ({ browser }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kel }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const cap = Date.now();
  const pasien = (jamLalu: number, i: number) => ({
    nik: `3578${String(cap + i).slice(-12)}`, nama_ibu: `Petunjuk ${i} ${String(cap).slice(-6)} (UJI E2E)`, alamat_lengkap: "Jl. Uji Petunjuk No. 1",
    kelurahan_id: kel!.id, no_whatsapp_ibu: "+6281200006666", diagnosis_sebelum_pulang: "Post partum normal",
    diagnosis_perawatan: "Perawatan luka perineum", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
    jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10), faskes_kunjungan_ulang: "PUSKESMAS",
    rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date(cap - jamLalu * 3600e3).toISOString(),
  });
  const { data: baris, error } = await admin.from("tr_discharge").insert([pasien(72, 1), pasien(1, 2)]).select("id, nama_ibu");
  expect(error).toBeNull();
  const lewat = baris!.find((b) => b.nama_ibu.startsWith("Petunjuk 1"))!.id;
  const baru = baris!.find((b) => b.nama_ibu.startsWith("Petunjuk 2"))!.id;
  try {
    for (const [email, teksLewat, teksBaru] of [
      ["bidan.rs@uji.test", "bidan puskesmas belum melaporkan kunjungan", "pastikan kunjungan rumah dilakukan sebelum batas 48 jam habis"],
      ["bidan.gundih@uji.test", "Segera kunjungi ibu di rumah", "kunjungi ibu di rumah sebelum batas 48 jam habis"],
      ["kapus.gundih@uji.test", "Hubungi bidan kelurahan agar ibu segera dikunjungi", "pastikan kunjungan rumah dilakukan sebelum batas 48 jam habis"],
    ]) {
      const konteks = await browser.newContext();
      const page = await konteks.newPage();
      await masuk(page, email);
      await page.goto(`/dashboard/pasien/${lewat}`);
      await expect(page.getByText(teksLewat)).toBeVisible();
      await expect(page.getByText("sebelum batas 48 jam habis")).toHaveCount(0);
      await page.goto(`/dashboard/pasien/${baru}`);
      await expect(page.getByText(teksBaru)).toBeVisible();
      await expect(page.getByText("Batas 48 jam sudah lewat")).toHaveCount(0);
      await konteks.close();
    }
  } finally {
    await admin.from("tr_discharge").delete().in("id", [lewat, baru]);
  }
});

test("Ibu tidak ditemui: tercatat tanpa menutup tugas, terlihat petugas lain, dan ditolak setelah laporan masuk", async ({ browser, page, request }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const [{ data: kel }, { data: rs }] = await Promise.all([
    admin.from("m_kelurahan").select("id").eq("nama_kelurahan", "Gundih").single(),
    admin.from("users").select("id, rumah_sakit_id").eq("email", "bidan.rs@uji.test").single(),
  ]);
  const cap = Date.now();
  const { data: d, error } = await admin.from("tr_discharge").insert({
    nik: `3578${String(cap).slice(-12)}`, nama_ibu: `Tidak Ditemui ${String(cap).slice(-6)} (UJI E2E)`, alamat_lengkap: "Jl. Uji Tidak Ditemui No. 1",
    kelurahan_id: kel!.id, no_whatsapp_ibu: "+6281200007777", diagnosis_sebelum_pulang: "Post partum normal",
    diagnosis_perawatan: "Perawatan luka perineum", rekomendasi_perawatan_rumah: "Jaga kebersihan luka",
    jadwal_kunjungan_ulang: new Date().toISOString().slice(0, 10), faskes_kunjungan_ulang: "PUSKESMAS",
    rs_asal_id: rs!.rumah_sakit_id, bidan_rs_id: rs!.id, waktu_krs: new Date(cap - 40 * 3600e3).toISOString(),
  }).select("id, token_kunjungan, deadline_sla").single();
  expect(error).toBeNull();
  const kirim = (data: Record<string, unknown>) => request.post("/api/v1/visit/tidak-bertemu", { data: { token_kunjungan: d!.token_kunjungan, ...data } });
  try {
    // Lewat tautan WhatsApp, tanpa login.
    await page.goto(`/visit/${d!.token_kunjungan}`);
    await page.getByRole("button", { name: "Catat ibu tidak ditemui" }).click();
    await page.getByRole("button", { name: "Simpan catatan" }).click();
    await expect(page.getByText("Pilih salah satu")).toBeVisible();
    await page.getByLabel("Ibu tidak ada di rumah").check();
    await page.getByLabel("Keterangan").fill("Sedang di rumah orang tua");
    await page.getByRole("button", { name: "Simpan catatan" }).click();
    await expect(page.getByText("Tugas ini tetap terbuka")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kunjungan yang belum bertemu ibu" })).toBeVisible();
    await expect(page.getByText("Sedang di rumah orang tua")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Simpan laporan kunjungan" })).toBeVisible();

    const { data: sesudah } = await admin.from("tr_discharge").select("status_kunjungan, deadline_sla").eq("id", d!.id).single();
    expect(sesudah).toEqual({ status_kunjungan: "PENDING", deadline_sla: d!.deadline_sla });
    const { data: baris } = await admin.from("tr_kunjungan_gagal").select("alasan, catatan, pelapor_id").eq("discharge_id", d!.id);
    expect(baris).toHaveLength(1);
    expect(baris![0]).toMatchObject({ alasan: "TIDAK_DI_RUMAH", pelapor_id: null });
    expect(baris![0].catatan).not.toContain("orang tua");
    const { count: wa } = await admin.from("log_notifikasi_wa").select("id", { count: "exact", head: true }).eq("discharge_id", d!.id);
    expect(wa).toBe(0);

    for (const [email, petunjuk] of [
      ["bidan.rs@uji.test", "sampaikan alamat yang benar ke puskesmas"],
      ["bidan.gundih@uji.test", "lalu ulangi kunjungan"],
      ["kapus.gundih@uji.test", "lalu atur kunjungan ulang"],
    ]) {
      const konteks = await browser.newContext();
      const hal = await konteks.newPage();
      await masuk(hal, email);
      await hal.goto(`/dashboard/pasien/${d!.id}`);
      await expect(hal.getByText(petunjuk)).toBeVisible();
      await expect(hal.getByText("Sedang di rumah orang tua")).toBeVisible();
      await expect(hal.getByText("lewat tautan WhatsApp", { exact: false }).first()).toBeVisible();
      if (email.startsWith("bidan.gundih")) {
        // Bidan yang login tercatat namanya.
        const res = await konteks.request.post("/api/v1/visit/tidak-bertemu", { data: { token_kunjungan: d!.token_kunjungan, alasan: "ALAMAT_TIDAK_DITEMUKAN" } });
        expect(res.status()).toBe(201);
      }
      await konteks.close();
    }
    const { data: bidan } = await admin.from("users").select("id").eq("email", "bidan.gundih@uji.test").single();
    const { count: olehBidan } = await admin.from("tr_kunjungan_gagal").select("id", { count: "exact", head: true }).eq("discharge_id", d!.id).eq("pelapor_id", bidan!.id);
    expect(olehBidan).toBe(1);

    // Tamu tidak bisa membaca tabelnya; petugas login tidak bisa menulis langsung.
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.from("tr_kunjungan_gagal").select("id")).data ?? []).toHaveLength(0);
    await anon.auth.signInWithPassword({ email: "bidan.gundih@uji.test", password: process.env.AKUN_UJI_PASSWORD! });
    expect((await anon.from("tr_kunjungan_gagal").insert({ discharge_id: d!.id, alasan: "LAINNYA" })).error).not.toBeNull();

    expect((await kirim({ alasan: "LAINNYA" })).status()).toBe(422);
    expect((await kirim({ alasan: "TIDAK_DI_RUMAH", token_kunjungan: "0".repeat(64) })).status()).toBe(404);
    await admin.from("tr_discharge").update({ token_expires_at: new Date(cap - 1000).toISOString() }).eq("id", d!.id);
    expect((await kirim({ alasan: "TIDAK_DI_RUMAH" })).status()).toBe(410);
    await admin.from("tr_discharge").update({ token_expires_at: new Date(cap + 86_400_000).toISOString() }).eq("id", d!.id);

    const { error: errVisit } = await admin.from("tr_home_visit").insert({ discharge_id: d!.id, suhu_tubuh: 36.6, status_hasil: "BAIK", konfirmasi_jadwal_kontrol: new Date().toISOString().slice(0, 10) });
    expect(errVisit).toBeNull();
    expect((await kirim({ alasan: "TIDAK_DI_RUMAH" })).status()).toBe(409);
  } finally {
    await admin.from("tr_discharge").delete().eq("id", d!.id);
  }
});
