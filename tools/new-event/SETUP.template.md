# הקמת האירוע: החתונה של {{short}}

{{weekday}}, {{dots}} ({{hebrewDate}}) · {{venue}} · קבלת פנים {{reception}}, חופה {{chuppah}}

> **לאשר את הפרטים האלה עם הזוג לפני הכל.**
> שום סוד, גיליון או מספר מאירוע קודם לא עובר לכאן. לכל אירוע יוצרים חדשים.

## 1. ריפואים
- [ ] שני ריפואים **פרטיים** חדשים: `{{slug}}-site` ו-`{{slug}}-call`, ולדחוף אליהם את שתי התיקיות.

## 2. גיליון ו-Apps Script
- [ ] גיליון חדש בגוגל שיטס: "רשימת מוזמנים - {{short}}". בכל לשונית הכותרות: `שם מלא | טלפון | קירבה | מוזמנים`.
- [ ] תוספים > Apps Script > להדביק את `{{slug}}-site/rsvp-apps-script.gs`. הסקריפט חייב להיפתח **מתוך הגיליון הזה**.
- [ ] Project Settings > Script Properties: `SECRET` = מחרוזת אקראית חדשה (`openssl rand -base64 30`).
- [ ] להריץ `testGuests` ולאשר הרשאות.
- [ ] Deploy > New deployment > Web app · Execute as: **Me** · Who has access: **Anyone**. לשמור את כתובת ה-`/exec`.
- [ ] בעדכוני קוד בהמשך: Manage deployments > עיפרון > New version, כדי שהכתובת לא תשתנה.

## 3. אתר (Vercel)
- [ ] ב-`index.html`: כתובת ה-`/exec` בשדה `rsvpUrl`.
- [ ] Vercel > Add New Project > `{{slug}}-site` · Framework: Other.
- [ ] משתנים: `ADMIN_KEY`, `SHEET_URL`, `SHEET_SECRET`, ואז Redeploy.
- [ ] `og:image` ב-`index.html`: כתובת מלאה, `{{siteUrl}}/assets/og.jpg`.
- [ ] בדיקה: `{{siteUrl}}/api/send-whatsapp?key=<ADMIN_KEY>&dry=1` מציג שמות של **האירוע הזה**.

## 4. וואטסאפ (Meta)
- [ ] אפליקציה ומספר **נפרדים** לאירוע. לאפליקציה יש Webhook אחד: שימוש באפליקציה קיימת ישלח את התשובות לאירוע אחר.
- [ ] תבנית `{{template}}`, עברית, Utility, משתנה מסוג מספר:

```
שלום {{guestVar}},
{{short}} מתחתנים ושמחים להזמין אתכם 💍
{{weekday}}, {{dots}} | ״{{venueName}}״, {{address}}, {{city}}
קבלת פנים {{reception}} | חופה {{chuppah}}

נשמח לדעת אם תגיעו: אפשר ללחוץ על הכפתורים כאן, או לאשר באתר החתונה.
```

- [ ] לחצנים: תשובה מהירה `מגיעים`, תשובה מהירה `לא נוכל להגיע`, ביקור באתר `לאתר החתונה` > {{siteUrl}}
- [ ] Webhook: `{{siteUrl}}/api/whatsapp`, ולהירשם ל-**messages**.
- [ ] משתנים ב-Vercel: `WA_TOKEN`, `WA_PHONE_ID`, `WA_TEMPLATE`={{template}}, `WA_LANG`=he, `WA_VERIFY_TOKEN`, `WA_APP_SECRET`.
- [ ] בדיקה על מספר אחד: `...&only=<טלפון>`

## 5. שיחות AI
- [ ] לפרוס את `{{slug}}-call` בשרת Node שרץ ברציפות ותומך ב-WebSocket (Railway או Cloud Run), בנפרד מאירועים אחרים. Node 22.18 ומעלה · build: `npm install && npm run build` · start: `npm start`. Vercel לא מתאים כאן.
- [ ] משתנים:

| משתנה | ערך |
|---|---|
| `ADMIN_KEY` | סיסמת הכניסה למוקד, לפחות 16 תווים (`openssl rand -base64 24`). לא אותה סיסמה כמו באתר |
| `SERVER_SECRET` | מחרוזת אקראית חדשה |
| `GEMINI_API_KEY` | מ-aistudio.google.com/apikey |
| `SHEET_URL`, `SHEET_SECRET` | של **האירוע הזה** |
| `APP_URL` | הכתובת הציבורית של השרת |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | |

- [ ] נכנסים למוקד עם הסיסמה. אין משתמשים אישיים: מי שיש לו את הסיסמה יכול להוציא שיחות. החלפת `ADMIN_KEY` מנתקת את כולם.
- [ ] יומן השיחות והתמלילים נשמרים בגיליון, בלשונית "יומן שיחות". מי שהגיליון משותף איתו רואה אותם.
- [ ] אפשר להשתמש באותו חשבון Twilio, ועדיף מספר נפרד.
- [ ] סימולטור: לבדוק את הגיית השמות. אחר כך שיחה אחת למספר שלכם.
- [ ] את מה שהסוכן אומר עורכים בלשונית "תסריט שיחה" בגיליון.

## 6. לפני שליחה לאורחים
- [ ] למחוק שורות בדיקה.
- [ ] אחרי האירוע: למחוק את לשונית "יומן שיחות", לסגור את השרת ולבטל מפתחות ומספרים.
- [ ] לשלוח בקבוצות של 50. חשבון Meta לא מאומת מוגבל ל-250 נמענים ביממה.
