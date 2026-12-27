"""A stand-in Supabase server for browser tests: answers the same HTTP calls
(auth, REST, RPC) that the real supabase-js library makes, from memory."""
import base64, json, time, uuid
from urllib.parse import urlparse, parse_qs

HOST = 'ozztxmxururvljwtucvg.supabase.co'


def b64(d):
    return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()


def jwt(uid, email):
    now = int(time.time())
    return '.'.join([b64({'alg': 'HS256', 'typ': 'JWT'}),
                     b64({'sub': uid, 'email': email, 'role': 'authenticated', 'aud': 'authenticated', 'exp': now + 3600, 'iat': now}),
                     'c2ln'])


class Fake:
    def __init__(self):
        self.offline = False
        self.users = {}       # email -> {id, password, name}
        self.profiles = {}    # id -> {name, code}
        self.rounds = []      # rows
        self.friendships = []  # {requester, addressee, status}
        self.log = []
        # people who already exist
        for uid, name, code in [('f-tom', 'Tom', 'TOMTOM'), ('f-noah', 'Noah', 'NOAH22'), ('f-sam', 'Sam', 'SAM123'), ('f-x', 'Stranger', 'XXXXXX')]:
            self.profiles[uid] = {'name': name, 'code': code, 'share_golf': True, 'share_life': False}
        self.rounds += [
            dict(kind='golf', title=None, place=None, id=str(uuid.uuid4()), user_id='f-tom', date='2026-12-06', course='Devou Park Golf Course', city='Covington', state='KY', lat=None, lon=None,
                 played_with=['Jeff'], front=41, back=40, total=81, note='Wind all day.', private=False, created_at='2026-12-06T18:00:00Z'),
            dict(kind='golf', title=None, place=None, id=str(uuid.uuid4()), user_id='f-tom', date='2026-11-02', course='Hidden Tom Round', city=None, state=None, lat=None, lon=None,
                 played_with=[], front=None, back=None, total=99, note=None, private=True, created_at='2026-11-02T18:00:00Z'),
            dict(kind='golf', title=None, place=None, id=str(uuid.uuid4()), user_id='f-noah', date='2026-12-07', course='A.J. Jolly Golf Course', city='Alexandria', state='KY', lat=None, lon=None,
                 played_with=[], front=None, back=None, total=95, note=None, private=False, created_at='2026-12-07T18:00:00Z'),
            dict(kind='golf', title=None, place=None, id=str(uuid.uuid4()), user_id='f-x', date='2026-12-05', course='Should Never Show', city=None, state=None, lat=None, lon=None,
                 played_with=[], front=None, back=None, total=70, note=None, private=False, created_at='2026-12-05T18:00:00Z'),
        ]
        # Tom: a shared life event with a photo, and a private one with a photo
        self.rounds += [
            dict(kind='life', id='tom-life-1', user_id='f-tom', date='2026-12-08', course=None, title='Caught a 6 lb bass', place='Lake Cumberland',
                 city=None, state=None, lat=None, lon=None, played_with=['Jeff'], front=None, back=None, total=None, note='Biggest yet.', private=False, created_at='2026-12-08T18:00:00Z'),
            dict(kind='life', id='tom-life-2', user_id='f-tom', date='2026-12-04', course=None, title='Private Tom Event', place=None,
                 city=None, state=None, lat=None, lon=None, played_with=[], front=None, back=None, total=None, note=None, private=True, created_at='2026-12-04T18:00:00Z'),
        ]
        self.photos = [
            dict(id='tp1', entry_id='tom-life-1', user_id='f-tom', path='f-tom/tom-life-1/tp1.jpg', thumb_path='f-tom/tom-life-1/tp1_t.jpg', width=800, height=600, position=0, created_at='2026-12-08T18:00:00Z'),
            dict(id='tp2', entry_id='tom-life-2', user_id='f-tom', path='f-tom/tom-life-2/tp2.jpg', thumb_path='f-tom/tom-life-2/tp2_t.jpg', width=800, height=600, position=0, created_at='2026-12-04T18:00:00Z'),
        ]
        self.files = {}
        self.ads_enabled = False
        self.ai_designs = False
        self.looks = []          # {id, user_id, name, prompt, recipe}
        self.ai_used = {}
        self.ai_requests = []
        self.print_orders_on = False
        self.life_events = False
        self.posters = False
        self.votes = {}
        self.seasons = {}       # (user_id, year) -> {year, summary, updated_at}
        self.products = [{'key': 'poster-large', 'name': 'Poster, 24 × 18 in', 'kind': 'poster', 'price_cents': 4500, 'bleed_mm': 4, 'active': True},
                         {'key': 'poster-medium', 'name': 'Poster, 16 × 12 in', 'kind': 'poster', 'price_cents': 3200, 'bleed_mm': 4, 'active': False}]
        self.orders = []
        self.print_files = {}
        self.order_requests = []
        self.owners = set()
        self.seed_jpeg = b''
        self.sign_log = []

    # ---------- helpers ----------
    def session(self, u, email):
        tok = jwt(u['id'], email)
        return {'access_token': tok, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600,
                'refresh_token': 'r-' + u['id'], 'user': self.user_obj(u, email)}

    def user_obj(self, u, email):
        return {'id': u['id'], 'aud': 'authenticated', 'role': 'authenticated', 'email': email,
                'user_metadata': {'name': u['name']}, 'app_metadata': {'provider': 'email'},
                'created_at': '2026-12-09T00:00:00Z', 'email_confirmed_at': '2026-12-09T00:00:00Z'}

    def uid_from(self, headers):
        a = headers.get('authorization', '')
        if not a.startswith('Bearer '):
            return None
        try:
            payload = a.split(' ', 1)[1].split('.')[1]
            payload += '=' * (-len(payload) % 4)
            return json.loads(base64.urlsafe_b64decode(payload)).get('sub')
        except Exception:
            return None

    def friends_of(self, uid):
        out = set()
        for f in self.friendships:
            if f['status'] == 'accepted' and uid in (f['requester'], f['addressee']):
                out.add(f['addressee'] if f['requester'] == uid else f['requester'])
        return out

    def visible(self, uid):
        fr = self.friends_of(uid)
        return [r for r in self.rounds if r['user_id'] == uid or (r['user_id'] in fr and not r['private'])]

    def visible_photos(self, uid):
        ids = {r['id'] for r in self.visible(uid)}
        return [p for p in self.photos if p['user_id'] == uid or p['entry_id'] in ids]

    def can_open(self, uid, path):
        if path.split('/')[0] == uid:
            return True
        return any(path in (p['path'], p['thumb_path']) for p in self.visible_photos(uid))

    @staticmethod
    def filt(rows, qs):
        for k, v in qs.items():
            if k in ('select', 'order', 'limit', 'offset', 'on_conflict', 'columns'):
                continue
            op, _, val = v[0].partition('.')
            if op == 'eq':
                rows = [r for r in rows if str(r.get(k)) == val]
            elif op == 'neq':
                rows = [r for r in rows if str(r.get(k)) != val]
        return rows

    # ---------- the router ----------
    def handle(self, route):
        req = route.request
        url = urlparse(req.url)
        if url.hostname != HOST:
            return route.continue_()
        if self.offline:
            return route.abort('internetdisconnected')
        path, qs, method = url.path, parse_qs(url.query), req.method
        if method == 'OPTIONS':
            return route.fulfill(status=200, headers=self.cors())
        if method == 'GET' and path.startswith('/storage/v1/object/sign/photos/'):
            p = path[len('/storage/v1/object/sign/photos/'):]
            data = self.files.get(p) or self.seed_jpeg
            return route.fulfill(status=200, headers={**self.cors(), 'content-type': 'image/jpeg'}, body=data)
        self._raw = req.post_data_buffer or b''
        body = {}
        if 'storage/v1/object/photos/' not in path and 'storage/v1/object/prints/' not in path and req.post_data:
            try:
                body = json.loads(req.post_data)
            except Exception:
                body = {}
        uid = self.uid_from(req.headers)
        self.log.append(f'{method} {path}')
        try:
            status, data = self.dispatch(method, path, qs, body, uid, req.headers)
        except PermissionError as e:
            status, data = 401, {'message': str(e)}
        if data is None:
            return route.fulfill(status=status, headers=self.cors(), body='')
        return route.fulfill(status=status, headers={**self.cors(), 'content-type': 'application/json'}, body=json.dumps(data))

    @staticmethod
    def cors():
        return {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*'}

    def dispatch(self, method, path, qs, body, uid, headers):
        # ----- auth -----
        if path == '/auth/v1/signup':
            email = body['email'].lower()
            if email in self.users:
                return 422, {'code': 'user_already_exists', 'msg': 'User already registered', 'message': 'User already registered'}
            u = {'id': 'me-' + uuid.uuid4().hex[:8], 'password': body['password'], 'name': (body.get('data') or {}).get('name', '')}
            self.users[email] = u
            self.profiles[u['id']] = {'name': u['name'], 'code': 'K7Q2MX', 'share_golf': True, 'share_life': False}
            # Tom is already a friend; Noah has sent a request
            self.friendships += [{'requester': u['id'], 'addressee': 'f-tom', 'status': 'accepted'},
                                 {'requester': 'f-noah', 'addressee': u['id'], 'status': 'pending'}]
            return 200, self.session(u, email)
        if path == '/auth/v1/token':
            gt = qs.get('grant_type', [''])[0]
            if gt == 'password':
                email = body.get('email', '').lower()
                u = self.users.get(email)
                if not u or u['password'] != body.get('password'):
                    return 400, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials', 'message': 'Invalid login credentials', 'code': 'invalid_credentials'}
                return 200, self.session(u, email)
            if gt == 'refresh_token':
                rid = body.get('refresh_token', '')[2:]
                for email, u in self.users.items():
                    if u['id'] == rid:
                        return 200, self.session(u, email)
                return 400, {'message': 'Invalid Refresh Token'}
        if path == '/auth/v1/user':
            for email, u in self.users.items():
                if u['id'] == uid:
                    return 200, self.user_obj(u, email)
            return 401, {'message': 'not signed in'}
        if path == '/auth/v1/logout':
            return 204, None
        if path == '/auth/v1/recover':
            return 200, {}

        if not uid:
            raise PermissionError('not signed in')

        # ----- tables -----
        if path == '/rest/v1/entries':
            if method == 'GET':
                rows = self.filt(self.visible(uid), qs)
                rows = sorted(rows, key=lambda r: (r['date'], r.get('created_at') or ''), reverse=True)
                if 'limit' in qs:
                    rows = rows[:int(qs['limit'][0])]
                return 200, rows
            if method == 'POST':
                for row in (body if isinstance(body, list) else [body]):
                    if row.get('user_id') != uid:
                        return 403, {'message': 'new row violates row-level security policy for table "rounds"'}
                    row = {**row, 'created_at': row.get('created_at') or time.strftime('%Y-%m-%dT%H:%M:%SZ')}
                    if row.get('kind') == 'golf' and not row.get('course'):
                        return 400, {'message': 'violates check constraint "entries_kind_fields"'}
                    if row.get('kind') == 'life' and not row.get('title'):
                        return 400, {'message': 'violates check constraint "entries_kind_fields"'}
                    i = next((i for i, r in enumerate(self.rounds) if r['id'] == row['id']), None)
                    if i is None:
                        self.rounds.append(row)
                    elif self.rounds[i]['user_id'] == uid:
                        self.rounds[i] = row
                return 201, None
            if method == 'DELETE':
                ids = {r['id'] for r in self.filt([r for r in self.rounds if r['user_id'] == uid], qs)}
                self.rounds = [r for r in self.rounds if r['id'] not in ids]
                self.photos = [p for p in self.photos if p['entry_id'] not in ids]
                return 204, None
        if path == '/rest/v1/photos':
            if method == 'GET':
                rows = self.filt(self.visible_photos(uid), qs)
                rows = sorted(rows, key=lambda r: r['position'])
                if 'select' in qs and qs['select'][0] != '*':
                    cols = qs['select'][0].split(',')
                    rows = [{c: r[c] for c in cols} for r in rows]
                return 200, rows
            if method == 'POST':
                for row in (body if isinstance(body, list) else [body]):
                    entry = next((r for r in self.rounds if r['id'] == row['entry_id']), None)
                    if row.get('user_id') != uid or not entry or entry['user_id'] != uid or not row['path'].startswith(uid + '/'):
                        return 403, {'message': 'new row violates row-level security policy for table "photos"'}
                    if sum(1 for p in self.photos if p['entry_id'] == row['entry_id'] and p['id'] != row['id']) >= 6:
                        return 400, {'message': 'An entry can have at most 6 photos'}
                    self.photos = [p for p in self.photos if p['id'] != row['id']] + [row]
                return 201, None
            if method == 'DELETE':
                ids = {p['id'] for p in self.filt([p for p in self.photos if p['user_id'] == uid], qs)}
                self.photos = [p for p in self.photos if p['id'] not in ids]
                return 204, None
        if path == '/rest/v1/app_settings':
            row = {'id': 1, 'ads_enabled': self.ads_enabled, 'ai_designs': self.ai_designs, 'print_orders': self.print_orders_on, 'life_events': self.life_events, 'posters': self.posters}
            return 200, (row if 'vnd.pgrst.object' in headers.get('accept', '') else [row])
        if path == '/rest/v1/rpc/set_posters':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can change this'}
            self.posters = bool(body['p_on'])
            return 200, self.posters
        if path == '/rest/v1/rpc/set_life_events':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can change this'}
            self.life_events = bool(body['p_on'])
            return 200, self.life_events
        if path == '/rest/v1/season_summaries':
            if not uid:
                return 401, {'message': 'not signed in'}
            if method == 'GET':
                return 200, [v for (u, _), v in sorted(self.seasons.items()) if u == uid]
            if method == 'POST':
                rows = body if isinstance(body, list) else [body]
                for r in rows:
                    if r.get('user_id') != uid:
                        return 403, {'message': 'new row violates row-level security policy'}
                    if not (r.get('summary') or '').strip():
                        return 400, {'message': 'violates check constraint'}
                    self.seasons[(uid, int(r['year']))] = {'year': int(r['year']), 'summary': r['summary'], 'updated_at': r.get('updated_at')}
                return 201, None
            if method == 'DELETE':
                y = int(qs.get('year', ['eq.0'])[0].split('.', 1)[1])
                self.seasons.pop((uid, y), None)
                return 204, None
        if path == '/rest/v1/interest_votes':
            if method == 'GET':
                v = self.votes.get(uid)
                if 'vnd.pgrst.object' in headers.get('accept', ''):
                    return (200, v) if v else (406, {'message': 'no rows'})
                return 200, [v] if v else []
            if method == 'POST':
                rows = body if isinstance(body, list) else [body]
                for r in rows:
                    if r.get('user_id') != uid:
                        return 403, {'message': 'new row violates row-level security policy'}
                    self.votes[uid] = {k: r.get(k) for k in ('life', 'sports', 'other', 'just_golf', 'updated_at')}
                return 201, None
        if path == '/rest/v1/rpc/interest_summary':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can see this'}
            vs = list(self.votes.values())
            sports = {}
            for v in vs:
                for x in v.get('sports') or []: sports[x] = sports.get(x, 0) + 1
            return 200, {'people': len(vs), 'life': sum(1 for v in vs if v.get('life')), 'just_golf': sum(1 for v in vs if v.get('just_golf')),
                         'sports': dict(sorted(sports.items(), key=lambda kv: -kv[1])), 'other': [v['other'] for v in vs if v.get('other')]}
        if path == '/rest/v1/rpc/set_ai_designs':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can change this'}
            self.ai_designs = bool(body['p_on'])
            return 200, self.ai_designs
        if path == '/rest/v1/rpc/set_print_orders':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can change this'}
            self.print_orders_on = bool(body['p_on'])
            return 200, self.print_orders_on
        if path == '/rest/v1/print_products':
            return 200, [p for p in self.products if p['active']]
        if path == '/rest/v1/print_orders':
            rows = [o for o in self.orders if o['user_id'] == uid or uid in self.owners]
            return 200, sorted(rows, key=lambda o: o['created_at'], reverse=True)
        if path.startswith('/storage/v1/object/prints/') and method in ('POST', 'PUT'):
            p = path[len('/storage/v1/object/prints/'):]
            if p.split('/')[0] != uid:
                return 400, {'message': 'new row violates row-level security policy'}
            self.print_files[p] = self._raw
            return 200, {'Key': 'prints/' + p}
        if path == '/functions/v1/print-order' and method == 'POST':
            self.order_requests.append(body)
            if not self.print_orders_on:
                return 503, {'error': 'Ordering prints is switched off right now.'}
            prod = next((p for p in self.products if p['key'] == body.get('product') and p['active']), None)
            if not prod:
                return 400, {'error': 'That size can’t be ordered yet.'}
            st = body.get('shipTo') or {}
            if not str(st.get('zip', '')).isdigit() or len(str(st.get('zip', ''))) != 5:
                return 400, {'error': 'Check the ZIP code.'}
            path_ = f"{uid}/{body['orderId']}.pdf"
            if path_ not in self.print_files:
                return 400, {'error': 'The PDF didn’t upload. Try again.'}
            self.orders.append({'id': body['orderId'], 'user_id': uid, 'product': prod['key'], 'title': body.get('title', ''), 'status': 'awaiting_payment',
                                'price_cents': prod['price_cents'], 'created_at': time.strftime('%Y-%m-%dT%H:%M:%SZ'), 'ship_to': st, 'problem': None})
            return 200, {'url': 'https://checkout.stripe.com/c/pay/cs_test_123', 'price_cents': prod['price_cents']}
        if path == '/rest/v1/custom_looks':
            if method == 'GET':
                return 200, [{k: l[k] for k in ('id', 'name', 'prompt', 'recipe')} for l in reversed(self.looks) if l['user_id'] == uid]
            if method == 'DELETE':
                ids = {l['id'] for l in self.filt([l for l in self.looks if l['user_id'] == uid], qs)}
                self.looks = [l for l in self.looks if l['id'] not in ids]
                return 204, None
        if path == '/functions/v1/design-look' and method == 'POST':
            self.ai_requests.append(body)
            if not uid:
                return 401, {'error': 'Please sign in again.'}
            if not self.ai_designs:
                return 503, {'error': 'AI designs are switched off right now.'}
            n = self.ai_used.get(uid, 0)
            if n >= 10:
                return 429, {'error': 'That’s all 10 designs for today. Try again tomorrow.'}
            self.ai_used[uid] = n + 1
            rec = {'name': 'Masters Green', 'blurb': 'Deep green and yellow, like a spring major.', 'paper': '#FBF8EE', 'ink': '#123D24',
                   'soft': '#5B6B5E', 'accent': '#0B6B3A', 'accent2': '#F2C230', 'rule': '#D9D3BC', 'tile': '#F1EDDC',
                   'titleFace': 'display', 'upperTitles': False, 'border': 'single', 'hero': 'best'}
            look = {'id': str(uuid.uuid4()), 'user_id': uid, 'name': rec['name'], 'prompt': body.get('prompt'), 'recipe': rec}
            self.looks.append(look)
            return 200, {'look': {k: look[k] for k in ('id', 'name', 'prompt', 'recipe')}, 'left': 10 - self.ai_used[uid]}
        if path == '/rest/v1/app_owners':
            rows = [{'user_id': uid}] if uid in self.owners else []
            if 'vnd.pgrst.object' in headers.get('accept', ''):
                return (200, rows[0]) if rows else (406, {'message': 'no rows'})
            return 200, rows
        if path == '/rest/v1/rpc/set_ads_enabled':
            if uid not in self.owners:
                return 400, {'message': 'Only the app owner can change this'}
            self.ads_enabled = bool(body['p_on'])
            return 200, self.ads_enabled
        if path == '/rest/v1/rpc/mark_supporter':
            self.profiles[uid]['supporter'] = True
            return 204, None
        if path == '/rest/v1/profiles':
            if method == 'GET':
                p = self.profiles.get(uid)
                rows = [p] if p else []
                if 'vnd.pgrst.object' in headers.get('accept', ''):
                    return (200, rows[0]) if rows else (406, {'message': 'no rows'})
                return 200, rows
            if method == 'PATCH':
                for k in ('name', 'share_golf', 'share_life'):
                    if k in body:
                        self.profiles[uid][k] = body[k]
                return 204, None

        # ----- functions -----
        if path == '/rest/v1/rpc/list_friends':
            out = []
            for f in self.friendships:
                if uid in (f['requester'], f['addressee']):
                    other = f['addressee'] if f['requester'] == uid else f['requester']
                    out.append({'id': other, 'name': self.profiles[other]['name'], 'status': f['status'], 'incoming': f['addressee'] == uid})
            return 200, out
        if path == '/rest/v1/rpc/add_friend':
            code = ''.join(ch for ch in body['friend_code'].upper() if ch.isalnum())
            them = next((i for i, p in self.profiles.items() if p['code'] == code), None)
            if not them:
                return 200, 'not_found'
            if them == uid:
                return 200, 'self'
            f = next((f for f in self.friendships if {f['requester'], f['addressee']} == {uid, them}), None)
            if f:
                if f['status'] == 'accepted':
                    return 200, 'already'
                if f['requester'] == them:
                    f['status'] = 'accepted'
                    return 200, 'accepted'
                return 200, 'pending'
            self.friendships.append({'requester': uid, 'addressee': them, 'status': 'pending'})
            return 200, 'sent'
        if path == '/rest/v1/rpc/respond_friend':
            for f in list(self.friendships):
                if f['requester'] == body['other'] and f['addressee'] == uid and f['status'] == 'pending':
                    if body['accept']:
                        f['status'] = 'accepted'
                    else:
                        self.friendships.remove(f)
            return 204, None
        if path == '/rest/v1/rpc/remove_friend':
            self.friendships = [f for f in self.friendships if {f['requester'], f['addressee']} != {uid, body['other']}]
            return 204, None
        if path == '/rest/v1/rpc/set_category_sharing':
            n = 0
            for r in self.rounds:
                if r['user_id'] == uid and r['kind'] == body['p_kind'] and r['private'] == body['p_share']:
                    r['private'] = not body['p_share']; n += 1
            return 200, n
        # ----- storage -----
        if path.startswith('/storage/v1/object/photos/') and method in ('POST', 'PUT'):
            p = path[len('/storage/v1/object/photos/'):]
            if p.split('/')[0] != uid:
                return 403, {'statusCode': '403', 'error': 'Unauthorized', 'message': 'new row violates row-level security policy'}
            self.files[p] = self._raw
            return 200, {'Key': 'photos/' + p, 'Id': str(uuid.uuid4())}
        if path == '/storage/v1/object/photos' and method == 'DELETE':
            gone = [p for p in body.get('prefixes', []) if p.split('/')[0] == uid and p in self.files]
            for p in gone:
                del self.files[p]
            return 200, [{'name': p} for p in gone]
        if path == '/storage/v1/object/sign/photos' and method == 'POST':
            out = []
            for p in body.get('paths', []):
                self.sign_log.append(p)
                ok = self.can_open(uid, p)
                out.append({'path': p, 'signedURL': f'/object/sign/photos/{p}?token=t' if ok else None, 'error': None if ok else 'Either the object does not exist or you do not have access to it'})
            return 200, out
        if path == '/rest/v1/rpc/delete_my_account':
            self.rounds = [r for r in self.rounds if r['user_id'] != uid]
            self.photos = [p for p in self.photos if p['user_id'] != uid]
            self.friendships = [f for f in self.friendships if uid not in (f['requester'], f['addressee'])]
            self.profiles.pop(uid, None)
            self.users = {e: u for e, u in self.users.items() if u['id'] != uid}
            self.deleted = True
            return 204, None
        return 404, {'message': f'no route {method} {path}'}
