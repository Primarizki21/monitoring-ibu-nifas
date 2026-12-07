import { expect, test, type Page } from "@playwright/test";

// Waktu tiap perpindahan halaman per akun. Jalankan: npx playwright test kecepatan --project=desktop
const AKUN = ["bidan.rs@uji.test", "bidan.gundih@uji.test", "kapus.gundih@uji.test", "dinkes@uji.test"];
const hasil: Record<string, Record<string, number>> = {};

async function ukur(page: Page, label: string, email: string, aksi: () => Promise<unknown>) {
  const mulai = Date.now();
  await aksi();
  await page.waitForLoadState("domcontentloaded");
  (hasil[email] ??= {})[label] = Date.now() - mulai;
}

for (const email of AKUN) {
  test(`kecepatan ${email}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Kata sandi").fill(process.env.AKUN_UJI_PASSWORD!);
    await ukur(page, "login", email, async () => {
      await page.getByRole("button", { name: "Masuk" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/login"));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    if (email.startsWith("bidan.rs")) {
      await ukur(page, "krs→dashboard", email, async () => {
        await page.getByRole("link", { name: "Dashboard" }).click();
        await page.waitForURL("**/dashboard**");
        await expect(page.getByRole("link", { name: "Hari ini", exact: true })).toBeVisible();
      });
    }
    await ukur(page, "tab detail", email, async () => {
      await page.getByRole("link", { name: "Data ibu nifas", exact: true }).click();
      await page.waitForURL(/tab=data/);
      await expect(page.getByText(/Nama ibu|Tidak ada ibu nifas/).first()).toBeVisible();
    });
    const baris = page.locator("a[href^='/dashboard/pasien/']:visible").first();
    if (await baris.count()) {
      await ukur(page, "detail pasien", email, async () => {
        await baris.click();
        await page.waitForURL(/\/dashboard\/pasien\//);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      });
      await ukur(page, "kembali", email, async () => {
        await page.goBack();
        await page.waitForURL(/tab=data/);
      });
    }
    await ukur(page, "tab hari ini", email, async () => {
      await page.getByRole("link", { name: "Hari ini", exact: true }).click();
      await page.waitForURL((u) => !u.search.includes("tab=data"));
    });
  });
}

test.afterAll(() => console.table(hasil));
