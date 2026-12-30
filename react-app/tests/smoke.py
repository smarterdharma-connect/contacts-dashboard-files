"""Smoke test: builds nothing, opens dist/ in headless Chrome against a fake server
(tests/fakeapi.js) and clicks through the main flows.

    VITE_GOOGLE_CLIENT_ID=test.apps.googleusercontent.com npm run build
    python3 tests/smoke.py          # needs: pip install playwright
"""
import asyncio, pathlib, subprocess, sys, time, socket
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
FAKE = (ROOT / "tests" / "fakeapi.js").read_text()
PORT = 4179
failed = []


def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name, extra)
    if not ok:
        failed.append(name)


async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", str(ROOT / "dist")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                socket.create_connection(("127.0.0.1", PORT), 0.2).close(); break
            except OSError:
                time.sleep(0.1)
        async with async_playwright() as p:
            try:
                b = await p.chromium.launch(channel="chrome")
            except Exception:
                b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
            ctx = await b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            pg = await ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.add_init_script(FAKE)
            await pg.route("**/gsi/client", lambda r: r.fulfill(content_type="text/javascript", body=""))
            await pg.route("**/fonts.g*", lambda r: r.abort())
            await pg.goto(f"http://127.0.0.1:{PORT}/")
            await pg.wait_for_selector("#fakeg")
            check("sign-in shows Google button, no password box", await pg.locator("input[type=password]").count() == 0)
            await pg.click("#fakeg")
            await pg.evaluate('__gcb({credential:"x"})')
            await pg.wait_for_selector(".cityb")
            check("signed in as owner", "owner" in await pg.inner_text("aside"))

            n = await pg.locator("tbody tr").count()
            check("overview lists companies", n > 0, n)
            await pg.click('path[data-mst="Karnataka"]')
            check("map click filters by state", "Karnataka" in await pg.locator(".cityb b").first.inner_text())

            # filters drawer: contacts mode with certified companies
            await pg.click('button:has-text("Filters")')
            await pg.select_option("#fd_sus", "yes")
            await pg.click('[role=dialog] button:has-text("Contacts")')
            txt = await pg.inner_text('[role=dialog] b:has-text("match")')
            check("filter panel counts", "companies" in txt, txt)
            await pg.click('[role=dialog] button:has-text("Show")')
            check("contacts view columns", "Job title" in await pg.inner_text("thead"))
            async with pg.expect_download() as d:
                await pg.click("button[data-ovexp]")
            check("contacts csv export", (await d.value).suggested_filename.endswith(".csv"))
            await pg.click('button:text-is("Reset")')
            await pg.click('button:text-is("Companies")')

            # campaigns
            await pg.click('button:has-text("Plan one")')
            await pg.fill("#cf_name", "Smoke campaign")
            await pg.fill("#cf_at", "2027-02-01")
            await pg.click('button:has-text("Save campaign")')
            check("campaign saved", "Smoke campaign" in await pg.inner_text("main"))

            # company page
            await pg.click('button[aria-label="Where Bengaluru Builders 1 came from"]')
            check("source pop-over", await pg.locator('[aria-label="Where this record came from"][role=dialog]').count() == 1)
            await pg.click('[role=dialog] button[aria-label="Close"]')
            await pg.click("button[data-crmco]")
            check("dummy CRM sync", "In sync" in await pg.inner_text(".facts"))
            await pg.fill("#ac_txt", "Intro call")
            await pg.click('button:has-text("Add"):not(:has-text("contact"))')
            check("activity logged", "Intro call" in await pg.inner_text("main"))
            await pg.click('button[aria-label="More: documents and actions"]')
            await pg.set_input_files("input[data-dmfile]", files=[{"name": "brochure.pdf", "mimeType": "application/pdf", "buffer": b"x"}])
            await pg.wait_for_selector(".dfile")
            dr = await pg.evaluate("__drive")
            check("document went to Drive", any(x[0] == "session" and x[1] == "brochure.pdf" and x[2] == "Company Documents/Bengaluru Builders 1" for x in dr) and any(x[0] == "put" for x in dr), dr)
            check("document is a Drive link", "drive.google.com" in await pg.locator(".dfile a").get_attribute("href"))
            await pg.click('[role=dialog] button[aria-label="Close"]')

            # add contact
            await pg.click('button:has-text("+ Add contact")')
            await pg.fill("#ad0", "Smoke Person")
            await pg.fill("#ad1", "smoke.person@bb1.in")
            await pg.fill("#ad5", "Bengaluru")
            await pg.click('button[data-addsave="1"]')
            await pg.wait_for_timeout(400)
            writes = await pg.evaluate("__writes")
            check("add contact writes to the database", any(w[0] == "contacts" for w in writes))
            await pg.click('button:has-text("+ Add contact")')
            await pg.fill("#ad1", "smoke.person@bb1.in")
            await pg.click('button[data-addsave="1"]')
            check("duplicate email blocked", "already" in await pg.inner_text('[role=dialog]'))
            await pg.click('[role=dialog] button:has-text("Cancel")')

            # search drop-down
            await pg.click("#gs")
            await pg.type("#gs", "bengaluru b", delay=30)
            check("search suggestions", await pg.locator("#sg .o").count() > 0)
            await pg.keyboard.press("ArrowDown")
            await pg.keyboard.press("Enter")
            check("search opens the company", "Developers · Snapshot" in await pg.inner_text("main"))

            await pg.wait_for_timeout(1200)
            writes = await pg.evaluate("__writes")
            check("campaigns/docs saved to shared settings", any(w[0] == "settings" and w[1] == "hub" for w in writes))

            # team + backup
            await pg.click('aside button[data-v="team"]')
            check("no password fields on Team", await pg.locator("input[type=password]").count() == 0)
            await pg.fill("#nu_e", "new.person@gmail.com")
            await pg.click("button[data-adduser]")
            await pg.wait_for_timeout(400)
            check("member added", "new.person@gmail.com" in await pg.inner_text("main"))
            check("Drive folder shared with member", ["share", "new.person@gmail.com"] in await pg.evaluate("__drive"))
            await pg.click("aside button[data-backup]")
            await pg.wait_for_timeout(600)
            check("backup ran", ["backup"] in await pg.evaluate("__drive"))
            check("backup message", "Backup saved to Google Drive" in await pg.inner_text("main"))
            await pg.click('aside button[data-v="team"]')
            check("backup shown on Team", "Last backup" in await pg.inner_text("main"))


            # contact edit, bulk move, workbook import
            await pg.click('aside button[data-v="contacts"]')
            await pg.fill("input[placeholder='Name, email, title, company']", "smoke.person")
            await pg.click("button[data-edit]")
            await pg.fill("#e3", "Head of Projects")
            await pg.click("button[data-save]")
            await pg.wait_for_timeout(400)
            check("contact edit saved", "Head of Projects" in await pg.inner_text("main"))
            await pg.click("input[data-sel]")
            await pg.fill("#bm_to", "goa")
            await pg.click("button[data-bmove]")
            await pg.wait_for_timeout(400)
            check("bulk move to state", "Moved 1 contacts to Goa" in await pg.inner_text("main"))
            await pg.click('aside button[data-v="import"]')
            import openpyxl, io
            wb = openpyxl.Workbook(); w = wb.active; w.title = "Developers"
            w.append(["Company", "Website", "Residential %", "Commercial %", "Established"]); w.append(["Bengaluru Builders 1", "bb1.in", "80", "20", "1999"])
            l = wb.create_sheet("Leadership"); l.append(["Company", "Name", "Designation"]); l.append(["Bengaluru Builders 1", "A Rao", "MD"])
            bio = io.BytesIO(); wb.save(bio)
            await pg.set_input_files("#mfile", files=[{"name": "book.xlsx", "mimeType": "application/octet-stream", "buffer": bio.getvalue()}])
            await pg.wait_for_selector("select[data-sk]")
            await pg.click("button[data-mgo]")
            await pg.wait_for_timeout(500)
            check("workbook imported", "companies from" in await pg.inner_text("main") and "leaders from" in await pg.inner_text("main"), await pg.inner_text("main"))

            await pg.click('aside button[data-v="signals"]')
            await pg.wait_for_selector("[data-sig]")
            check("signals feed lists stories", await pg.locator("[data-sig]").count() == 2)
            await pg.click('button:has-text("Karnataka")')
            await pg.wait_for_timeout(600)
            check("signals state filter", await pg.locator("[data-sig]").count() == 1, await pg.evaluate("window.__sigq"))
            check("failed source is reported", "did not answer" in await pg.inner_text("main"))
            await pg.click('[data-sig] button[title="Save for later"]')
            await pg.wait_for_timeout(300)
            check("save a story", "Saved" in await pg.locator("[data-sig]").first.inner_text())
            await pg.click("button[data-fetch]")
            await pg.wait_for_timeout(600)
            check("fetch latest reports result", "new" in await pg.inner_text("[role=status]"), await pg.inner_text("[role=status]"))
            await pg.click('[data-sig] button:has-text("Bengaluru Builders 1")')
            await pg.wait_for_timeout(600)
            check("story company opens profile with News card", "Latest stories that mention this developer" in await pg.inner_text("main") and await pg.locator("[data-sig]").count() >= 1)

            for v in ["contacts", "lists", "import", "export", "team", "personas"]:
                await pg.click(f'aside button[data-v="{v}"]')
            check("old screens open", True)
            await pg.click('aside button[data-v="personas"]')
            check("personas list", "Company Leadership" in await pg.inner_text("main") or await pg.locator("input[aria-label='Persona name']").count() > 0)
            check("no page errors", not errs, errs)
            await b.close()
    finally:
        srv.terminate()
    sys.exit(1 if failed else 0)


asyncio.run(main())
