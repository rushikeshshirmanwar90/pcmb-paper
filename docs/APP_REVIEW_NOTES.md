# App Review resubmission: Quest (com.codewithrushi.quest)

Apple asked for more information (not a crash or a single bug). This file has:
1. what must be fixed or done before resubmitting,
2. the screen-recording script,
3. the text to paste into **App Store Connect → App Review Information → Notes** (kept under the 4,000-character limit).

---

## 1. Before you resubmit (checklist)

- [ ] **Deploy the backend** (`papers`) to the live server. The app's new "Delete account" calls `DELETE /api/auth/me/delete`, which now also accepts tuition-owner requests.
- [ ] **Make a new iOS build** (`npx eas-cli@latest build -p ios --profile production`) and submit it. The app has no `expo-updates`, so the in-app account deletion only reaches Apple in a new binary.
- [ ] **Create the demo accounts on the live server** with `papers/scripts/create-review-demo.mjs` (see the comment at its top). Use email addresses you own. Log in with each of the three on a real iPhone before submitting.
- [ ] **Licensing for the content (item 6), see section 4 below. Do this before resubmitting.**
- [ ] Check the **screenshots** in App Store Connect show real screens in use (a student's home, a test, practice, the teacher's results), not the login or splash screen (Guideline 2.3.3).
- [ ] Set **Sign-in required: Yes** in App Review Information and put the student login in the username/password fields too.
- [ ] Record the video (section 2), upload it unlisted (YouTube "Unlisted" or a Google Drive link set to "Anyone with the link"), and put the link in the notes.

---

## 2. Screen recording script (physical iPhone, latest iOS)

Settings → Control Centre → add **Screen Recording**. Start recording **before** opening the app. Aim for 4–6 minutes, no cuts.

1. **Launch** Quest from the home screen (the recording must start here).
2. **Registration:** tap Create account, fill name, email, phone, password → the email-verification code screen → enter the code → the **Join your tuition** screen. Say/caption: "A student or teacher joins their institute with a joining code."
3. On that screen, tap **Delete my account** → show the list of what is deleted → enter the password → confirm → the app returns to the login screen. *(This is the account-deletion flow Apple requires.)*
4. **Student login** (demo student): home with the announcement, **Practice** (open a subject → chapter → answer two questions, show the solution), open a **test** if one is live, then **Profile → Delete account** (open the sheet, show it, then cancel, so you keep the demo account).
5. Log out. **Teacher login** (demo teacher): their batch, **Create test** → pick questions → schedule it for the demo batch; open **test results**; post an announcement.
6. Log out. **Tuition owner login** (demo owner): People (add a student), Batches (joining code), Requests, and **Profile → Delete account** showing the "request deletion" wording (cancel).
7. Show there is **no payment anywhere** (say so in a caption).

---

## 3. Paste into the Notes field

> Replace the bracketed parts. It's about 3,500 characters with them, under the 4,000 limit; keep your replacements short.

```
SCREEN RECORDING (physical iPhone, iOS [26.x]): [unlisted video link]
It starts at app launch and shows registration, email verification, login for all three account types, the main features, and account deletion.

1. PURPOSE AND AUDIENCE
Quest is a study and test app for coaching institutes ("tuitions") in India that prepare Class 11-12 students for JEE and NEET, and for their teachers and students. Teachers build tests from a topic-organised question bank, schedule them for a batch, and see each student's results. Students take those tests, practise past-year questions by chapter, and see their progress and streaks. Institute owners manage batches, teachers, students, timetables and announcements. It replaces paper tests, WhatsApp groups and spreadsheets. Quest is a general platform open to any institute, not an internal app for one organisation: any coaching institute can be onboarded, and anyone can create an account and join their institute with the joining code it gives them.

2. HOW TO REVIEW (all accounts share one password)
Student: [student email]
Teacher: [teacher email]
Institute owner: [owner email]
Password: [password]
They belong to "Quest Demo Institute", batch "JEE 11th Demo". No sample files are needed.
- Student: Home shows announcements and upcoming tests; Practice > pick a subject and chapter > answer questions and see solutions; Profile.
- Teacher: open the batch; Create test > choose questions > schedule for "JEE 11th Demo"; test results; announcements.
- Owner: People (add/edit students and teachers), Batches (create a batch, joining codes), Requests (approve students), Timetable, Announcements.
New accounts: Create account > verify email with the code sent to it > enter a joining code. A new account is not in an institute until it joins one, so please use the demo accounts to see the features.

ACCOUNT DELETION: Profile > Delete account (also "Delete my account" on the join screen). Students, teachers and new accounts are deleted at once with all their data after confirming the password. An institute owner's account holds its students' records, so the owner submits the deletion in the app and we permanently delete the institute and its data within 7 days.

USER CONTENT: Only an institute's owner and its teachers post announcements, and only to students enrolled in that institute. There is no public content, no chat and no student-to-student messaging. The owner can delete any announcement.

PAYMENTS: None. There are no purchases, subscriptions or paid features in the app.

3. EXTERNAL SERVICES
- Our own backend API (Next.js) hosted on Vercel: [confirm host]
- MongoDB Atlas: database
- Email over SMTP ([Gmail/your provider]): verification codes and invitations
- Expo Push Notification Service / Apple Push Notification service: announcement and test notifications
- Cloudinary: hosting of question diagrams
No third-party AI service, analytics SDK, advertising SDK or payment processor is used. [If study explanations are switched on: they come from an open-source model running on our own server and are labelled as AI-generated.] Login is our own email and password (no third-party sign-in).

4. REGIONAL DIFFERENCES
The app works the same in every region where it is available. Its content follows the Indian JEE/NEET syllabus and is in English.

5. REGULATED INDUSTRY / THIRD-PARTY MATERIAL
[See section 4 of the checklist: describe your licence or permission for the question bank and textbook content, and attach or link the document.]
```

---

## 4. Item 6: the content licence (read this before resubmitting)

Apple asks for documents showing you are allowed to provide **protected third-party material**. Two parts of Quest's content fall under this:

- **The question bank (~256,000 questions with solutions).** `extractor/vedclass.py` downloads it from **vedclass.com** using a browser identity. Unless you have a written licence or permission from Vedclass, you cannot honestly claim authorisation, and Apple can reject or later remove the app under Guideline 5.2 (Intellectual Property). Distributing it in a paid or public app also exposes you to a copyright claim from Vedclass.
- **NCERT textbook content** (the textbook sections and the "based on the textbook" explanations). NCERT's material is copyrighted by NCERT. Using it in a commercial app needs NCERT's permission.

Options, best first:
1. **Get written permission or a licence** from Vedclass (and from NCERT for the textbook content), then attach or link it in section 5 of the notes.
2. **Replace the content** with questions you have rights to: written by your own teachers, licensed from a publisher, or contributed by the institutes themselves (teachers can already add questions).
3. **Ship without the scraped bank:** remove it from what the app serves until you have rights. The apps for institutes, tests, batches and results still work with questions the institutes add.

Don't resubmit with section 5 empty, and don't claim permission you don't have. Apple can ask for the documents, and a false answer can get the developer account terminated.

---

## 5. If Apple raises Guideline 3.2 (apps for specific businesses)

The risk: a newly registered user can't do anything until a tuition approves them, and tuitions are created by us. If Apple says the app is for specific organisations, the answers are:
- point to the notes: it's a platform for any institute (like Google Classroom), not one company's internal app;
- strengthen it by letting an institute **sign itself up** in the app (today only the platform admin can create one), and/or by giving unaffiliated students something to use (for example free past-year practice) before they join;
- or, as the last resort, distribute as a **Custom App** through Apple Business Manager, which means institutes install it through their organisation, not the public App Store.
