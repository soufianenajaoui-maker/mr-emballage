# MR Emballage — الموقع ونظام التسيير (المرحلة 1 و 2)

`api/` : Express + MongoDB + Socket.io (Render) · `web/` : Next.js 16 PWA (Vercel)

## شنو كاين فالمرحلة 1
- حسابات وأدوار (Admin, Confirmation, Livreur, Production)، تفعيل/إيقاف، آخر دخول.
- منتوجات بـ variantes و SKU وأثمنة حسب الكمية.
- ستوك: دخول، حجز ملي تتأكد الطلبية، خروج ملي تتصيفط، رجوع، تصحيح و inventaire، تنبيه وقيمة الستوك.
- طلبيات: يدوي و import Excel، حالات التأكيد، historique، ملاحظات، المكررين (48 ساعة)، توزيع أوتوماتيكي أو يدوي.
- Audit log و Socket.io.

## المرحلة 2: الموقع
- `/` الكاتالوغ، `/produit/:id`، `/panier` (الخلاص عند الاستلام)، `/devis` (برفع اللوغو).
- الداشبورد: `/admin/login`، وطلبيات الموقع كتدخل مباشرة.
- بعد النشر: Produits (الصور والوصف)، و Paramètres (أثمنة التوصيل و WhatsApp).
- جرب رفع لوغو كبير (قريب من 10 Mo) بعد النشر، حيت كيدوز عبر Vercel.
- مازال خاص: صفحات الشروط (CGV) وسياسة الخصوصية.

## تجربة سريعة (بأمر واحد)
خاصك Node 20.9+ فقط. من فولدر المشروع:

    npm run demo

كيشغل قاعدة بيانات محلية، الـ API، الموقع ومنتوجات تجريبية. رقم الدخول وكلمة السر كيبانو فالـ terminal.

## التجربة فالحاسوب (Node 20.9+)
MongoDB خاصو يكون replica set (Atlas مزيان).

    cd api && cp .env.example .env   # عمر القيم
    npm install && npm run dev

    cd web && cp .env.example .env.local
    npm install && npm run dev       # http://localhost:3000

Tests: `cd api && npm test` (كيتيليشارجي MongoDB أول مرة)، ولا حدد `MONGODB_URI_TEST`
لقاعدة خاوية ديال التجربة (كتتمسح).

## النشر
### 1. MongoDB Atlas
1. صاوب cluster و database user.
2. Network Access: زيد الـ Outbound IPs ديال Render (كاينين فصفحة السيرفيس).
3. انسخ الـ connection string.

### 2. Render (API)
New → Web Service → هاد الـ repo.

| الإعداد | القيمة |
|---|---|
| Root Directory | `api` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

Environment: `MONGODB_URI`، `JWT_SECRET` (32 حرف عشوائي ولا كثر)، `NODE_ENV=production`،
`WEB_ORIGIN` (رابط Vercel بلا `/` فالآخر).
لـ "نسيت كلمة السر": `BREVO_API_KEY` و `MAIL_FROM` (إيميل مأكد فـ brevo.com).

### حساب الـ Admin الأول
من الكمبيوتر ديالك: صاوب `api/.env` وحط فيه غير `MONGODB_URI` ديال Atlas
(وزيد الـ IP ديالك فـ Network Access)، ومن بعد:

    cd api && npm install && npm run create-admin

كتكتب السمية والتيليفون والإيميل وكلمة السر (ما كتبانش).

### 3. Vercel (Web)
New Project → هاد الـ repo → Root Directory: `web`.
Environment: `API_URL` و `NEXT_PUBLIC_SOCKET_URL` = رابط Render (بلا `/` فالآخر).
من بعد رجع لـ Render وحط رابط Vercel فـ `WEB_ORIGIN`.

### 4. فالتيليفون
حل رابط Vercel → "Ajouter à l'écran d'accueil".

## ملاحظات
- Render المجاني كينعس: أول طلب كيتعطل. للخدمة اليومية خاص plan مخلص.
- الـ backup اليومي مازال ما تزادش (المرحلة 5).

## كيفاش تجرب لوحة الإدارة (`npm run demo`)
1. Catalogue → Produits → + Produit: صور، variantes، paliers، Personnalisable.
2. Voir le site: شوف المنتوج ودير طلبية.
3. Commandes: Filtres، Confirmer، رفع لوغو/BAT، Bon de livraison.
4. Équipe → + Compte (agent) ودخل بيه من نافذة خاصة.
