"""Exercise the actual frontend + disposable API without touching hosted data."""
import os, time, tempfile, subprocess, secrets, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
origin = "http://127.0.0.1:39214"
Path("test-artifacts").mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as directory:
    env = dict(os.environ, NODE_ENV="test", PORT="39214", PORTFOLIO_TEST_FRONTEND="1",
        BLOG_STORAGE="sqlite-demo", DEMO_DB_PATH=directory+"/test.sqlite", SESSION_SECRET=secrets.token_hex(32), APP_ORIGIN=origin)
    server = subprocess.Popen(["node","app.js"],env=env)
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(origin+"/healthz",timeout=1).close()
                break
            except Exception: time.sleep(.2)
        with sync_playwright() as p:
            browser=p.chromium.launch()
            for width in [360, 390, 768, 1440]:
                page=browser.new_page(viewport={"width":width,"height":900})
                errors=[]
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.goto(origin)
                expect(page.get_by_role("heading",name="Good code. Better stories.")).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                if width==1440: page.screenshot(path="test-artifacts/login.png",full_page=True)
                page.get_by_role("button",name="Explore guest workspace").click()
                expect(page.get_by_role("heading",name="Journal",exact=True)).to_be_visible(timeout=20000)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                if width==1440: page.screenshot(path="test-artifacts/feed.png",full_page=True)
                if width==390: page.screenshot(path="test-artifacts/mobile.png",full_page=True)
                page.get_by_role("button",name="Write an article").click()
                page.get_by_label("Title",exact=True).fill("QA article")
                page.get_by_label("Article",exact=True).fill("Disposable test content.")
                if width==1440: page.screenshot(path="test-artifacts/editor.png",full_page=True)
                page.get_by_role("button",name="Publish article").click()
                expect(page.get_by_role("heading",name="QA article")).to_be_visible()
                page.get_by_role("button",name="Like",exact=True).click()
                expect(page.get_by_role("button",name="Liked",exact=True)).to_be_visible()
                page.get_by_role("button",name="Edit",exact=True).click()
                page.get_by_label("Title",exact=True).fill("Updated QA")
                page.get_by_role("button",name="Save changes").click()
                expect(page.get_by_role("heading",name="Updated QA")).to_be_visible()
                page.once("dialog",lambda dialog:dialog.accept())
                page.get_by_role("button",name="Delete",exact=True).click()
                expect(page.get_by_role("heading",name="Updated QA")).to_have_count(0)
                page.get_by_role("button",name="Profile",exact=True).click()
                page.get_by_label("Display name").fill("QA author")
                page.get_by_role("button",name="Save profile").click()
                expect(page.get_by_text("Welcome, QA author.")).to_be_visible()
                page.get_by_role("button",name="Sign out").click()
                expect(page.get_by_role("heading",name="Welcome back")).to_be_visible()
                assert not errors,errors
                page.close()
            # Independent account UI test (synthetic credentials only, disposable database).
            page=browser.new_page(viewport={"width":390,"height":844})
            page.goto(origin)
            page.get_by_role("button",name="Create account",exact=True).click()
            expect(page.get_by_role("heading",name="Create an account")).to_be_visible()
            page.locator('input[name=username]').fill("qa_browser_account")
            page.locator('input[name=password]').fill("DemoPass1234!")
            page.get_by_role("button",name="Show password").click()
            expect(page.locator('input[name=password]')).to_have_attribute("type","text")
            page.get_by_role("button",name="Hide password").click()
            expect(page.locator('input[name=password]')).to_have_attribute("type","password")
            page.locator('#auth-form button[type=submit]').click()
            expect(page.get_by_text("Welcome, qa_browser_account.")).to_be_visible(timeout=20000)
            page.get_by_role("button",name="Sign out").click()
            expect(page.get_by_role("heading",name="Create an account")).to_be_visible()
            page.locator('.tabs button').filter(has_text="Sign in").click()
            page.locator('input[name=username]').fill("qa_browser_account")
            page.locator('input[name=password]').fill("DemoPass1234!")
            page.locator('#auth-form button[type=submit]').click()
            expect(page.get_by_text("Welcome, qa_browser_account.")).to_be_visible(timeout=20000)
            page.reload()
            expect(page.get_by_text("Welcome, qa_browser_account.")).to_be_visible(timeout=20000)
            page.close()
            browser.close()
    finally:
        server.terminate();server.wait(timeout=10)
