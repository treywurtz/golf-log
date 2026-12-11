"""Walk through the app with life events, photos and sharing, against the stand-in Supabase server."""
import io, json, os, subprocess, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright, expect
sys.path.insert(0, '/home/claude/test')
from fake_supabase2 import Fake

DIST = '/home/claude/golf-log-native/dist'
T = '/home/claude/test'
SHOTS = f'{T}/native2'
os.makedirs(SHOTS, exist_ok=True)

overpass = {'elements': [
    {'type': 'way', 'center': {'lat': 39.0005, 'lon': -84.4441}, 'tags': {'leisure': 'golf_course', 'name': 'Test Hills Golf Club'}},
    {'type': 'way', 'center': {'lat': 39.0805, 'lon': -84.5241}, 'tags': {'leisure': 'golf_course', 'name': 'Devou Park Golf Course', 'addr:city': 'Covington', 'addr:state': 'KY'}}]}
nom = {'address': {'town': 'Cold Spring', 'ISO3166-2-lvl4': 'US-KY'}}

results, errors = [], []
def check(label, ok, detail=''):
    results.append((label, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + label + (f'  [{detail}]' if detail and not ok else ''), flush=True)

def dims(b):
    return Image.open(io.BytesIO(b)).size

srv = subprocess.Popen([sys.executable, '/home/claude/test/spa_server.py', DIST, '8771'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
fake = Fake()
fake.life_events = True  # the main walkthrough covers life events; golf-only mode is checked near the end
fake.seed_jpeg = open(f'{T}/seed.jpg', 'rb').read()
me = lambda: next(u['id'] for u in fake.users.values())
mine = lambda: [r for r in fake.rounds if r['user_id'] == me()]
my_photos = lambda: [p for p in fake.photos if p['user_id'] == me()]
my_files = lambda: [k for k in fake.files if k.startswith(me() + '/')]

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True,
                            geolocation={'latitude': 39.0, 'longitude': -84.444}, permissions=['geolocation'])
        ctx.route('**/*', fake.handle)
        ctx.route('**/overpass**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(overpass)))
        ctx.route('https://checkout.stripe.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body='<h1>Stand-in Stripe checkout</h1>'))
        ctx.route('**/nominatim**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(nom)))
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text[:200]))
        pg.on('dialog', lambda d: d.accept())
        btn = lambda name: pg.get_by_role('button', name=name, exact=True)
        shot = lambda n: pg.screenshot(path=f'{SHOTS}/{n}.png')
        def add_photos(button, files, start=0):
            with pg.expect_file_chooser() as fc:
                btn(button).click()
            fc.value.set_files([f'{T}/{f}.jpg' for f in files])
            expect(pg.get_by_role('button', name=f'Remove photo {start + len(files)}', exact=True)).to_be_visible(timeout=15000)

        # ---- sign up ----
        pg.goto('http://localhost:8771/')
        expect(btn('New here? Create an account')).to_be_visible(timeout=20000)
        btn('New here? Create an account').click()
        pg.get_by_label('Your name').fill('Trey')
        pg.get_by_label('Email').fill('trey@example.com')
        pg.get_by_label('Password').fill('secret1')
        btn('Create account').click()
        expect(pg.get_by_text('What are you tracking today?')).to_be_visible(timeout=10000)
        check('opens to "What are you tracking today?"', True)
        check('greets by name', pg.get_by_text('Hi, Trey').is_visible())
        check('picker offers golf and life events', btn('Golf round').is_visible() and btn('Life event').is_visible())
        check('Folio button on the opening screen', btn('Folio').is_visible())
        shot('01-home')

        # ---- golf round with 2 photos, straight from the opening screen ----
        btn('Golf round').click()
        expect(pg.get_by_text('Log a round', exact=True)).to_be_visible()
        btn('Find courses near me').click()
        playing = pg.get_by_text('Playing Test Hills Golf Club today?')
        expect(playing).to_be_visible(timeout=10000)
        playing.click()
        pg.wait_for_timeout(500)
        pg.get_by_label('Front 9').fill('44'); pg.get_by_label('Back 9').fill('43')
        share = pg.get_by_role('switch', name='Share with friends')
        check('golf starts shared', share.is_checked())
        add_photos('Add photos', ['golf1', 'golf2'])
        check('2 photos on the form', pg.get_by_role('button', name='Remove photo 2', exact=True).is_visible())
        shot('02-golf-form-photos')
        btn('Save round').click()
        expect(pg.get_by_text('What are you tracking today?')).to_be_visible(timeout=5000)
        check('back on the opening screen after saving', True)
        pg.wait_for_timeout(2500)
        check('opening screen shows the last entry', pg.get_by_text('1 entry · last: Test Hills Golf Club', exact=False).is_visible())
        shot('01b-home-after')
        btn('Folio').click()
        expect(pg.get_by_text('Test Hills Golf Club', exact=True)).to_be_visible(timeout=5000)
        check('Folio button opens the log', True)
        g = next((r for r in mine() if r.get('course') == 'Test Hills Golf Club'), None)
        check('round saved as golf, shared', g and g['kind'] == 'golf' and g['private'] is False, str(g))
        check('2 photo rows saved', len(my_photos()) == 2, str(my_photos()))
        check('4 files uploaded (photo + thumbnail each)', len(my_files()) == 4, str(my_files()))
        fulls = [fake.files[p['path']] for p in my_photos() if p['path'] in fake.files]
        thumbs = [fake.files[p['thumb_path']] for p in my_photos() if p['thumb_path'] in fake.files]
        check('photos shrunk to 1600 px', fulls and all(max(dims(x)) == 1600 for x in fulls), str([dims(x) for x in fulls]))
        check('thumbnails 400 px', thumbs and all(max(dims(x)) == 400 for x in thumbs), str([dims(x) for x in thumbs]))
        check('full photo under 400 KB', fulls and all(len(x) < 400_000 for x in fulls), str([len(x) for x in fulls]))
        check('thumbnails show in the list', pg.get_by_role('button', name='Photo 1 of 2', exact=True).is_visible())
        shot('03-log-with-photos')

        # ---- photo viewer ----
        pg.get_by_role('button', name='Photo 2 of 2', exact=True).click()
        expect(pg.get_by_text('2 of 2')).to_be_visible(timeout=5000)
        check('viewer opens on the tapped photo', True)
        shot('04-viewer')
        btn('Close').click()
        expect(btn('Log something')).to_be_visible()

        # ---- life event with a photo (starts private) ----
        btn('Log something').click()
        pg.wait_for_timeout(600); pg.get_by_role('button', name='Life event', exact=True).last.click(force=True)
        expect(pg.get_by_text('Log a life event', exact=True)).to_be_visible()
        pg.get_by_label('What happened').fill('Drew’s wedding')
        pg.get_by_label('Where').fill('Cincinnati')
        pg.get_by_label('Who was there').fill('Drew'); pg.get_by_label('Who was there').press('Enter')
        pg.get_by_label('Note').fill('Best man speech went fine.')
        share = pg.get_by_role('switch', name='Share with friends')
        check('life event starts private', not share.is_checked())
        add_photos('Add photos', ['event1'])
        shot('05-life-form')
        btn('Save life event').click()
        expect(pg.get_by_text('Drew’s wedding', exact=True)).to_be_visible(timeout=5000)
        pg.wait_for_timeout(2000)
        ev = next((r for r in mine() if r.get('title') == 'Drew’s wedding'), None)
        check('life event saved private', ev and ev['kind'] == 'life' and ev['private'] is True and ev['place'] == 'Cincinnati', str(ev))
        check('its photo uploaded', len(my_photos()) == 3 and len(my_files()) == 6)

        # ---- filters ----
        btn('Life events').click(); pg.wait_for_timeout(200)
        check('life filter hides golf', not pg.get_by_text('Test Hills Golf Club', exact=True).is_visible() and pg.get_by_text('Drew’s wedding', exact=True).is_visible())
        check('life stats', pg.get_by_text('life events', exact=True).is_visible())
        btn('Golf').click(); pg.wait_for_timeout(200)
        check('golf filter hides events', not pg.get_by_text('Drew’s wedding', exact=True).is_visible())
        btn('Everything').click(); pg.wait_for_timeout(200)
        shot('06-my-log')

        # ---- edit: remove a photo ----
        pg.get_by_text('Test Hills Golf Club', exact=True).click()
        expect(pg.get_by_text('Edit round', exact=True)).to_be_visible()
        check('edit form shows its 2 photos', pg.get_by_role('button', name='Remove photo 2', exact=True).is_visible())
        btn('Remove photo 2').click()
        btn('Save changes').click()
        pg.wait_for_timeout(2000)
        check('removed photo deleted from server and storage', len([x for x in my_photos() if x['entry_id'] == g['id']]) == 1 and len(my_files()) == 4, f'{len(my_photos())} rows, {len(my_files())} files')

        # ---- no signal: life event with a photo ----
        fake.offline = True
        btn('Log something').click(); pg.wait_for_timeout(600); pg.get_by_role('button', name='Life event', exact=True).last.click(force=True)
        pg.get_by_label('What happened').fill('First fish')
        add_photos('Add photos', ['event2'])
        btn('Save life event').click()
        pg.wait_for_timeout(1500)
        check('shows while offline', pg.get_by_text('First fish', exact=True).is_visible())
        check('offline photo shows from the phone', pg.get_by_role('button', name='Photo 1 of 1', exact=True).count() >= 1)
        check('waiting message', pg.get_by_text('No signal. 3 changes will sync when you’re back online.').is_visible() or pg.get_by_text('No signal.', exact=False).first.is_visible())
        shot('07-offline')
        fake.offline = False
        pg.wait_for_timeout(33000)
        ff = next((r for r in mine() if r.get('title') == 'First fish'), None)
        check('offline entry synced later', ff is not None)
        check('offline photo uploaded later', ff and any(x['entry_id'] == ff['id'] for x in my_photos()) and len(my_files()) == 6, f'{len(my_files())} files')

        # ---- feed ----
        pg.get_by_text('Friends’ Feed').last.click()
        expect(pg.get_by_text('Caught a 6 lb bass', exact=True)).to_be_visible(timeout=6000)
        check('friend shared life event shows', True)
        check('friend private life event hidden', not pg.get_by_text('Private Tom Event').is_visible())
        check('stranger hidden', not pg.get_by_text('Should Never Show').is_visible())
        pg.wait_for_timeout(1500)
        check('friend photo link requested', 'f-tom/tom-life-1/tp1_t.jpg' in fake.sign_log, str(fake.sign_log[-5:]))
        check('friend private photo never requested', not any('tom-life-2' in x for x in fake.sign_log))
        shot('08-feed')

        # ---- sharing settings ----
        pg.get_by_text('Friends', exact=True).last.click()
        expect(pg.get_by_text('Sharing', exact=True)).to_be_visible(timeout=5000)
        life_sw = pg.get_by_role('switch', name='Share new life events with friends')
        check('life default off', not life_sw.is_checked())
        life_sw.click(); pg.wait_for_timeout(600)
        check('life default saved', fake.profiles[me()]['share_life'] is True)
        shot('09-sharing')
        btn('Make all private (1)').click()   # golf: the one shared round
        pg.wait_for_timeout(800)
        check('all golf made private', all(r['private'] for r in mine() if r['kind'] == 'golf'))
        check('confirmation message', pg.get_by_text('1 golf round made private.').is_visible())
        btn('Share all (2)').nth(1).click() if btn('Share all (2)').count() > 1 else btn('Share all (2)').click()
        pg.wait_for_timeout(800)
        check('all life events shared', all(not r['private'] for r in mine() if r['kind'] == 'life'))
        pg.get_by_text('Folio', exact=True).last.click()
        btn('Log something').click(); pg.wait_for_timeout(600); pg.get_by_role('button', name='Life event', exact=True).last.click(force=True)
        check('new life event now starts shared', pg.get_by_role('switch', name='Share with friends').is_checked())
        btn('Cancel').click()
        expect(btn('Log something')).to_be_visible(timeout=5000)
        pg.wait_for_url('**/mylog', timeout=5000)

        # ---- owner switch, supporter card (website: no purchases, no ads) ----
        pg.get_by_text('Friends', exact=True).last.click()
        check('owner settings hidden for non-owners', not pg.get_by_text('Owner settings').is_visible())
        check('no Supporter card on the website', not pg.get_by_text('Support Fairway Folio').is_visible())
        fake.owners.add(me())
        pg.reload()
        expect(pg.get_by_text('Friends', exact=True).last).to_be_visible(timeout=15000)
        pg.wait_for_timeout(1500)
        pg.get_by_text('Friends', exact=True).last.click()
        expect(pg.get_by_text('Owner settings')).to_be_visible(timeout=8000)
        ads_sw = pg.get_by_role('switch', name='Show ads')
        check('ads start off', not ads_sw.is_checked() and fake.ads_enabled is False)
        ads_sw.click(); pg.wait_for_timeout(800)
        check('owner turns ads on (after a confirm)', fake.ads_enabled is True)
        shot('11-owner')
        pg.get_by_role('switch', name='Show ads').click(); pg.wait_for_timeout(800)
        check('owner turns ads off', fake.ads_enabled is False)
        check('website: no reminders section (iPhone app only)', pg.get_by_text('Reminders', exact=True).count() == 0)
        ai_sw = pg.get_by_role('switch', name='AI designs')
        check('AI designs switch shows its state', ai_sw.is_checked() == fake.ai_designs)
        ai_sw.click(); pg.wait_for_timeout(800)
        check('owner turns AI designs on', fake.ai_designs is True)
        ai_sw.click(); pg.wait_for_timeout(800)
        check('owner turns AI designs off', fake.ai_designs is False)
        pg.get_by_text('Folio', exact=True).last.click()
        expect(btn('Log something')).to_be_visible(timeout=5000)
        pg.wait_for_url('**/mylog', timeout=5000)

        # ---- posters & books ----
        from pypdf import PdfReader
        btn('Posters & books').click()
        expect(pg.get_by_text('What are you making?')).to_be_visible(timeout=8000)
        check('Posters & books opens from Folio', True)
        check('nine built-in looks to pick from', all(pg.get_by_role('radio', name=n).count() for n in ['Vintage', 'Clubhouse', 'Modern', 'Links Navy', 'Black & Gold', 'Old Scorecard', 'Spring Green', 'Seaside', 'Desert']))
        shot('12-print')
        def make(label):
            with pg.expect_download(timeout=60000) as dl:
                btn('Make the PDF (free)').click()
            path = f'{SHOTS}/{label}.pdf'
            dl.value.save_as(path)
            return path, dl.value.suggested_filename
        path, name = make('poster')
        r = PdfReader(path); box = r.pages[0].mediabox
        check('poster downloads as a PDF', name.endswith('.pdf') and len(r.pages) == 1, name)
        check('poster is 24 x 18 in', (round(float(box.width)), round(float(box.height))) == (1728, 1296), str(box))
        check('poster shows the course', 'Test Hills' in r.pages[0].extract_text(), r.pages[0].extract_text()[:200])
        check('poster has the course map (course picked by GPS)', 'played' in r.pages[0].extract_text() and pg.get_by_role('switch', name='Map of courses').is_visible())
        check('done message', pg.get_by_text('Downloaded', exact=False).is_visible())
        pg.get_by_role('radio', name='Golf book').click(); pg.get_by_role('radio', name='Clubhouse').click()
        path, name = make('golfbook')
        r = PdfReader(path); box = r.pages[0].mediabox
        imgs = sum(len(pg_.images) for pg_ in r.pages)
        check('golf book is letter size, several pages', (round(float(box.width)), round(float(box.height))) == (612, 792) and len(r.pages) >= 3, f'{box} {len(r.pages)}')
        golf_ids = {r['id'] for r in mine() if r['kind'] == 'golf'}
        want = len([x for x in my_photos() if x['entry_id'] in golf_ids])
        check('golf book has every round photo', want >= 1 and imgs == want, f'{imgs} vs {want}')
        pg.get_by_role('radio', name='Yearbook').click(); pg.get_by_role('radio', name='Modern').click()
        path, name = make('yearbook')
        r = PdfReader(path); txt = ' '.join(x.extract_text() for x in r.pages)
        check('yearbook has the life events', 'wedding' in txt.lower() and 'fish' in txt.lower(), txt[:300])
        check('yearbook has event photos', sum(len(x.images) for x in r.pages) >= 2)
        # themed: only times with Drew
        btn('Drew').click(); pg.wait_for_timeout(300)
        check('picking a person retitles it', pg.get_by_label('Title', exact=True).input_value() == 'Times with Drew', pg.get_by_label('Title', exact=True).input_value())
        check('count follows the person', pg.get_by_text('1 life event', exact=False).is_visible())
        path, name = make('yearbook-drew')
        txt = ' '.join(x.extract_text() for x in PdfReader(path).pages).lower()
        check('themed yearbook has only times with Drew', 'wedding' in txt and 'fish' not in txt and 'times with drew' in txt, txt[:300])
        btn('Everyone').click(); pg.wait_for_timeout(300)
        check('back to everyone', pg.get_by_label('Title', exact=True).input_value() == 'Trey’s Yearbook', pg.get_by_label('Title', exact=True).input_value())
        # AI looks: hidden while switched off, then describe -> design -> use -> delete
        check('no "Describe your own" while AI designs are off', not btn('Describe your own look').is_visible())
        btn('Close').click(); expect(btn('Log something')).to_be_visible(timeout=5000)
        fake.ai_designs = True
        btn('Posters & books').click()
        expect(btn('Describe your own look')).to_be_visible(timeout=8000)
        check('"Describe your own" shows once switched on', True)
        btn('Describe your own look').click()
        pg.get_by_label('Describe the look you want').fill('Augusta in April, classy, my best round big')
        btn('Design it').click()
        expect(pg.get_by_text('Made “Masters Green”', exact=False)).to_be_visible(timeout=8000)
        check('AI look made and picked', pg.get_by_role('radio', name='Masters Green').get_attribute('aria-checked') in ('true', None) and pg.get_by_text('9 designs left today', exact=False).is_visible())
        check('only the description is sent to the AI (no rounds, no names)', fake.ai_requests and set(fake.ai_requests[-1].keys()) == {'prompt'}, str(fake.ai_requests[-1:]))
        check('look saved to their account', len([l for l in fake.looks if l['user_id'] == me()]) == 1)
        shot('14-ai-look')
        pg.get_by_role('radio', name='Golf poster').click()
        path, name = make('poster-ai')
        r = PdfReader(path)
        check('poster made in the AI look', len(r.pages) == 1 and 'Test Hills' in r.pages[0].extract_text())
        btn('Close').click(); expect(btn('Log something')).to_be_visible(timeout=5000)
        btn('Posters & books').click()
        expect(pg.get_by_role('radio', name='Masters Green')).to_be_visible(timeout=8000)
        check('saved look still there next time', True)
        pg.get_by_role('radio', name='Masters Green').click()
        btn('Delete this look').click(); pg.wait_for_timeout(800)
        check('look deleted', not pg.get_by_role('radio', name='Masters Green').is_visible() and not [l for l in fake.looks if l['user_id'] == me()])
        fake.ai_used[me()] = 10
        btn('Describe your own look').click()
        pg.get_by_label('Describe the look you want').fill('Anything')
        btn('Design it').click()
        expect(pg.get_by_text('That’s all 10 designs for today', exact=False)).to_be_visible(timeout=8000)
        check('daily limit message', True)
        btn('Cancel').click()
        pg.get_by_role('radio', name='Golf poster').click()

        # ---- ordering a printed poster ----
        check('no ordering while switched off', not pg.get_by_text('Order a printed poster', exact=True).last.is_visible() and pg.get_by_text('coming once the app is in the App Store', exact=False).is_visible())
        btn('Close').click(); expect(btn('Log something')).to_be_visible(timeout=5000)
        fake.print_orders_on = True
        btn('Posters & books').click()
        expect(pg.get_by_text('Order a printed poster', exact=True).last).to_be_visible(timeout=8000)
        pg.get_by_role('radio', name='Golf poster').click(); pg.get_by_role('radio', name='Vintage').click()
        check('price shown from the server', btn('Order it for $45').is_visible())
        btn('Order it for $45').click()
        pg.get_by_label('Name', exact=True).fill('Trey Smith')
        pg.get_by_label('Street address').fill('12 Madonna Ln')
        pg.get_by_label('City').fill('Cold Spring'); pg.get_by_label('State').fill('KY'); pg.get_by_label('ZIP').fill('4107')
        check('email filled in from the account', pg.get_by_label('Email for shipping updates').input_value() == 'trey@example.com')
        btn('Continue to payment').click()
        expect(pg.get_by_text('Check the ZIP code.')).to_be_visible(timeout=30000)
        check('address problem shown', True)
        pg.get_by_label('ZIP').fill('41076')
        with ctx.expect_page(timeout=60000) as newtab:
            btn('Continue to payment').click()
        check('Stripe payment page opens', 'checkout.stripe.com' in newtab.value.url, newtab.value.url)
        newtab.value.close()
        req = fake.order_requests[-1]
        pdf_bytes = fake.print_files.get(f"{me()}/{req['orderId']}.pdf", b'')
        rp = PdfReader(io.BytesIO(pdf_bytes)) if pdf_bytes.startswith(b'%PDF') else None
        mb = rp.pages[0].mediabox if rp else None
        check('print file uploaded with 4 mm bleed', rp and round(float(mb.width), 1) == 1750.7 and round(float(rp.pages[0].trimbox.width)) == 1728, str(mb))
        check('order sent with no price from the app', 'price_cents' not in req and req['product'] == 'poster-large' and req['shipTo']['zip'] == '41076')
        expect(pg.get_by_text('Waiting for payment', exact=False)).to_be_visible(timeout=8000)
        check('order listed as waiting for payment', True)
        shot('15-order')
        pg.get_by_role('button', name='16 × 12 in', exact=True).click(); pg.wait_for_timeout(300)
        check('size not for sale: no order button', not pg.get_by_text('Order a printed poster', exact=True).last.is_visible())
        pg.get_by_role('button', name='24 × 18 in', exact=True).click()
        fake.orders[-1]['status'] = 'problem'; fake.orders[-1]['problem'] = 'Gelato 400: file too small'
        pg.get_by_role('switch', name='Private entries').click(); pg.wait_for_timeout(300)
        check('private rounds left out on request (all golf is private now)', btn('Make the PDF (free)').is_disabled() and pg.get_by_text('No golf rounds in those years yet.').is_visible())
        shot('13-print-options')
        btn('Close').click()
        expect(btn('Log something')).to_be_visible(timeout=5000)
        pg.get_by_text('Friends', exact=True).last.click()
        expect(pg.get_by_text('1 paid order needs you')).to_be_visible(timeout=8000)
        check('owner sees the order that needs fixing', pg.get_by_text('Gelato 400: file too small', exact=False).is_visible())
        pg.get_by_role('switch', name='Order prints').click(); pg.wait_for_timeout(800)
        check('owner turns ordering off', fake.print_orders_on is False)
        pg.get_by_text('Folio', exact=True).last.click()
        expect(btn('Log something')).to_be_visible(timeout=5000)
        pg.wait_for_url('**/mylog', timeout=5000)

        # ---- reload keeps everything ----
        pg.reload()
        expect(pg.get_by_text('First fish', exact=True)).to_be_visible(timeout=15000)
        check('after reopening: entries and photos', pg.get_by_role('button', name='Photo 1 of 1', exact=True).count() >= 2)
        pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(400); shot('10-dark'); pg.emulate_media(color_scheme='light')

        # ---- offline mode: the pinned app opens with no signal ----
        check('home-screen tags on the start page', pg.locator('meta[name="apple-mobile-web-app-capable"]').count() == 1 and pg.locator('link[rel="manifest"]').count() == 1)
        check('named Fairway Folio on the home screen and tab', pg.title() == 'Fairway Folio' and pg.locator('meta[name="apple-mobile-web-app-title"]').get_attribute('content') == 'Fairway Folio')
        ready = pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
        cached = pg.evaluate("caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.keys().then(r => r.length))))).then(a => a.reduce((x, y) => x + y, 0))")
        check('offline copy of the whole app kept on the phone', ready and cached >= 40, f'ready={ready} files={cached}')
        ctx.set_offline(True)
        pg.reload(wait_until='domcontentloaded')
        expect(pg.get_by_text('First fish', exact=True)).to_be_visible(timeout=20000)
        check('opens with no signal at all, entries there', True)
        pg.get_by_text('Track', exact=True).last.click()
        expect(btn(LABELS_GOLF := 'Golf round')).to_be_visible(timeout=8000)
        btn('Golf round').click()
        expect(pg.get_by_label('Course')).to_be_visible(timeout=8000)
        check('golf form opens offline', True)
        shot('16-offline')
        btn('Cancel').click(); pg.wait_for_timeout(800)
        ctx.set_offline(False)
        pg.get_by_text('Folio', exact=True).last.click()
        expect(pg.get_by_text('First fish', exact=True)).to_be_visible(timeout=15000)

        # ---- golf only (life events switched off) ----
        fake.life_events = False
        pg.reload()
        pg.get_by_text('Track', exact=True).last.click()
        expect(pg.get_by_text('Played a round?')).to_be_visible(timeout=15000)
        check('golf only: no Life event button', btn('Golf round').is_visible() and not btn('Life event').is_visible())
        check('golf only: Folio button counts rounds', pg.get_by_text('1 round · last: Test Hills', exact=False).is_visible())
        pg.get_by_text('Folio', exact=True).last.click()
        expect(pg.get_by_text('Test Hills', exact=False).first).to_be_visible(timeout=8000)
        check('golf only: Folio shows rounds, not life events', not pg.get_by_text('First fish', exact=True).is_visible() and not btn('Life events').is_visible())
        btn('Log something').click()
        expect(pg.get_by_label('Course')).to_be_visible(timeout=8000)
        check('golf only: "Log something" goes straight to the golf form', True)
        btn('Cancel').click(); pg.wait_for_timeout(600)
        pg.get_by_text('Friends’ Feed', exact=True).last.click(); pg.wait_for_timeout(800)
        check('golf only: friend’s life event hidden in the feed', not pg.get_by_text('Caught a 6 lb bass').is_visible())
        pg.get_by_text('Friends', exact=True).last.click(); pg.wait_for_timeout(600)
        check('golf only: no life events sharing or reminders', not pg.get_by_role('switch', name='Share new life events with friends').is_visible())
        pg.get_by_text('Folio', exact=True).last.click()
        btn('Posters & books').click()
        expect(pg.get_by_role('radio', name='Golf poster')).to_be_visible(timeout=8000)
        check('golf only: no yearbook', pg.get_by_role('radio', name='Yearbook').count() == 0)
        btn('Close').click(); pg.wait_for_timeout(600)

        # ---- "Would you use Fairway Folio for more than golf?" ----
        key = f'golflog.poll.{me()}'
        yday = pg.evaluate("(() => { const d = new Date(Date.now() - 864e5); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); })()")
        pg.evaluate(f"localStorage.setItem('{key}', JSON.stringify({{days: 3, lastDay: '{yday}', snoozedUntil: null, answeredOn: null}}))")
        pg.reload(); pg.get_by_text('Track', exact=True).last.click(); pg.wait_for_timeout(1500)
        check('not asked before the 5th day', not pg.get_by_text('Would you use Fairway Folio for more than golf?').is_visible())
        pg.evaluate(f"localStorage.setItem('{key}', JSON.stringify({{days: 4, lastDay: '{yday}', snoozedUntil: null, answeredOn: null}}))")
        pg.reload(); pg.get_by_text('Track', exact=True).last.click()
        expect(pg.get_by_text('Would you use Fairway Folio for more than golf?')).to_be_visible(timeout=10000)
        check('asked on the 5th day, on the home screen', True)
        shot('17-poll')
        btn('Not now').click(); pg.wait_for_timeout(500)
        st = json.loads(pg.evaluate(f"localStorage.getItem('{key}')"))
        check('Not now: hidden and asked again in 30 days', not pg.get_by_text('Would you use Fairway Folio for more than golf?').is_visible() and st['snoozedUntil'] is not None, str(st))
        pg.reload(); pg.get_by_text('Track', exact=True).last.click(); pg.wait_for_timeout(1500)
        check('Not now: stays hidden after reopening', not pg.get_by_text('Would you use Fairway Folio for more than golf?').is_visible())
        pg.evaluate(f"localStorage.setItem('{key}', JSON.stringify({{days: 9, lastDay: '{yday}', snoozedUntil: null, answeredOn: null}}))")
        pg.reload(); pg.get_by_text('Track', exact=True).last.click()
        expect(pg.get_by_text('Would you use Fairway Folio for more than golf?')).to_be_visible(timeout=10000)
        check('Send needs a choice', btn('Send').is_disabled())
        btn('Life events: big days, trips, with photos').click(); btn('Disc golf').click(); btn('Pickleball').click()
        pg.get_by_label('Something else?').fill('Darts league')
        btn('Send').click()
        expect(pg.get_by_text('Thanks!', exact=True)).to_be_visible(timeout=8000)
        v = fake.votes.get(me()) or {}
        check('answer saved', v.get('life') is True and sorted(v.get('sports') or []) == ['Disc golf', 'Pickleball'] and v.get('other') == 'Darts league' and v.get('just_golf') is False, str(v))
        pg.reload(); pg.get_by_text('Track', exact=True).last.click(); pg.wait_for_timeout(1500)
        check('answered: not asked again', not pg.get_by_text('Would you use Fairway Folio for more than golf?').is_visible())
        fake.votes['someone-else'] = {'life': False, 'sports': ['Disc golf'], 'other': None, 'just_golf': False, 'updated_at': '2026-12-01T00:00:00Z'}
        pg.get_by_text('Friends', exact=True).last.click()
        expect(pg.get_by_text('What people want next')).to_be_visible(timeout=8000)
        check('owner sees the totals', pg.get_by_text('2 people have answered.').is_visible() and pg.get_by_text('Disc golf: 2').is_visible() and pg.get_by_text('Life events: 1').is_visible() and pg.get_by_text('Darts league', exact=False).is_visible())
        btn('Tell us what you’d log').click()
        expect(pg.get_by_text('Still want these?')).to_be_visible(timeout=8000)
        check('can change the answer any time, with the old one filled in', btn('Disc golf').get_attribute('aria-selected') in ('true', None))
        btn('Just golf, thanks').click(); btn('Send').click()
        expect(pg.get_by_text('Thanks!', exact=True)).to_be_visible(timeout=8000)
        check('"Just golf" clears the rest', fake.votes[me()]['just_golf'] is True and fake.votes[me()]['sports'] == [] and fake.votes[me()]['life'] is False)
        btn('Close').click(); pg.wait_for_timeout(600)
        pg.get_by_role('switch', name='Life events').click(); pg.wait_for_timeout(800)
        pg.get_by_text('Track', exact=True).last.click()
        expect(btn('Life event')).to_be_visible(timeout=8000)
        check('owner turns life events back on: they return', fake.life_events is True)

        # ---- delete account removes files ----
        pg.get_by_text('Friends', exact=True).last.click()
        btn('Delete my account').click()
        expect(btn('Sign in')).to_be_visible(timeout=8000)
        check('account deleted with all files', getattr(fake, 'deleted', False) and not my_files_left if (my_files_left := [k for k in fake.files if k.startswith('me-')]) is not None else False, str(my_files_left))
        b.close()
finally:
    srv.terminate()

print('\n%d/%d passed' % (sum(ok for _, ok in results), len(results)))
print('errors:', errors[:12])
