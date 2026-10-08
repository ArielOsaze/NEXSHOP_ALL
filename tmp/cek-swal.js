const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const log = [];
    page.on("request", (r) => { if (/sweetalert/i.test(r.url())) log.push("REQ  " + r.url().slice(0, 80)); });
    page.on("response", (r) => { if (/sweetalert/i.test(r.url())) log.push("RES  " + r.status() + "  " + r.url().slice(0, 70)); });
    page.on("pageerror", (e) => log.push("ERR  " + e.message.slice(0, 100)));
    page.on("console", (m) => { if (m.type() === "error") log.push("CONS " + m.text().slice(0, 110)); });

    await page.setRequestInterception(true);
    page.on("request", (req) => {
        if (/sweetalert2/i.test(req.url())) {
            const isi = fs.readFileSync(path.join(ROOT, "tmp", "vendor", "sweetalert2.all.min.js"), "utf8");
            req.respond({ status: 200, contentType: "application/javascript; charset=utf-8", body: isi });
        } else req.continue();
    });

    await page.goto(base + "/admin/dashboard", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 5000));

    console.log("  ── peristiwa sweetalert ──");
    log.slice(0, 12).forEach((l) => console.log("    " + l));
    if (!log.length) console.log("    (tidak ada permintaan sweetalert sama sekali)");

    const cek = await page.evaluate(() => ({
        swal: typeof Swal,
        script: Array.from(document.querySelectorAll("script")).map((s) => s.src).filter((s) => /sweetalert/i.test(s)),
        html: document.documentElement.outerHTML.length,
        judul: document.title
    }));
    console.log("\n  ── keadaan halaman ──");
    console.log("    typeof Swal : " + cek.swal);
    console.log("    judul       : " + cek.judul);
    console.log("    script swal : " + (cek.script.length ? cek.script.join(", ").slice(0, 90) : "TIDAK ADA"));
    console.log("    panjang html: " + cek.html);

    await browser.close();
    server.close();
})().catch((e) => console.log("  ❌ " + e.message));
