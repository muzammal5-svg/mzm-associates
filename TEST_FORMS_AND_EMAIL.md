# MZM Forms & Email Testing Guide

## 🧪 Test Strategy

**Goal**: Verify all forms work correctly and send emails properly.

---

## 1️⃣ Feedback Form Test

### Location
- **Page**: `/feedback`
- **Also available**: Help page (`/help`) with modal

### Test Steps

#### A. Test Feedback Form Submission
```
1. Navigate to: https://app.dailydiary-mzm.com/feedback
2. Fill form:
   - Name: "Test User"
   - Email: "test@example.com"
   - Subject: "Test Feedback"
   - Message: "This is a test message"
   - Suggestions: "Add this feature"
3. Click "Send Feedback"
4. Expected: Green success message
```

#### B. Verify Database Entry
```
1. Go to: https://supabase.com/dashboard
2. Project: mzm-associates
3. Table: feedback
4. Check new row with:
   - name: "Test User"
   - email: "test@example.com"
   - subject: "Test Feedback"
   - message: "This is a test message"
   - suggestions: "Add this feature"
   - status: "pending"
   - created_at: Recent timestamp
```

#### C. Verify Email Sending
```
Check both email addresses:

TO USER:
- Recipient: test@example.com
- Subject: "Thank you for your feedback - Daily Diary MZM"
- Contains: User's feedback echoed back
- Status: Should arrive in inbox/spam

TO ADMIN:
- Recipient: dailydiary.mzm@gmail.com
- Subject: "New Feedback: Test Feedback"
- Contains: Full feedback details + user info + timestamp
- Status: Should arrive in inbox
```

---

## 2️⃣ Form Validation Test

### Test Invalid Inputs

#### Missing Fields
```
1. Leave Name empty → Should show error
2. Leave Email empty → Should show error
3. Leave Subject empty → Should show error
4. Leave Message empty → Should show error
5. Click submit → Form blocks submission
```

#### Invalid Email
```
1. Enter Email: "not-an-email"
2. Click submit → Should show "Invalid email address"
3. Try Email: "test@domain"
4. Click submit → Should show error (no TLD)
```

#### Field Length
```
1. Subject: Max allowed characters?
2. Message: Can handle multiline?
3. Suggestions: Optional field works?
```

---

## 3️⃣ Email Configuration Check

### SMTP Settings
```
Verify in Vercel Environment Variables:
✓ SMTP_HOST = smtp.gmail.com (or configured provider)
✓ SMTP_PORT = 587
✓ SMTP_USER = your-email@gmail.com
✓ SMTP_PASSWORD = app-specific-password
✓ SMTP_SECURE = false (for port 587)
✓ SMTP_FROM = your-email@gmail.com
✓ FEEDBACK_EMAIL = dailydiary.mzm@gmail.com
```

### Gmail App Password
```
1. Go to: https://myaccount.google.com/security
2. Enable 2-Factor Authentication (if not already)
3. Generate App Password for Gmail
4. Use this in SMTP_PASSWORD (not your main password)
```

---

## 4️⃣ Database Check

### Feedback Table Structure
```sql
-- Should have:
- id (uuid, primary key)
- user_id (uuid, nullable)
- name (text, required)
- email (text, required)
- subject (text, required)
- message (text, required)
- suggestions (text, nullable)
- status (text, default: 'pending')
- created_at (timestamp)
- updated_at (timestamp)

-- RLS Policies:
- Users can read own feedback
- Anonymous can insert
- Admin can read all
```

### Test RLS
```
1. As user: Can see own feedback? ✓
2. As user: Can see other's feedback? ✗
3. As admin: Can see all? ✓
```

---

## 5️⃣ Error Handling Test

### Network Issues
```
1. Turn off internet
2. Try to submit form
3. Should show: "Network error"
4. Turn on internet
5. Try again → Should work
```

### Server Errors
```
1. Break database (temporarily)
2. Try to submit form
3. Should show: "Failed to submit feedback"
4. Fix database
5. Try again → Should work
```

### Email Failures (graceful degradation)
```
1. Invalid SMTP credentials
2. Try to submit form
3. Should STILL save to database
4. Should show: "Feedback submitted successfully"
5. Email doesn't send but doesn't block submission
```

---

## ✅ Checklist

### Front-End
- [ ] Form displays correctly
- [ ] All fields visible
- [ ] Borders visible (navy blue)
- [ ] MessageCircle icon shows in sidebar
- [ ] "Feedback" label shows (not "nav.feedback")
- [ ] Form responsive on mobile
- [ ] Form responsive on tablet
- [ ] Form responsive on desktop

### Form Submission
- [ ] Submit button disabled while loading
- [ ] Loading spinner shows
- [ ] Success message appears
- [ ] Form clears on success
- [ ] Modal closes on success
- [ ] No console errors

### Database
- [ ] Feedback saves to database
- [ ] user_id populated correctly
- [ ] created_at timestamp correct
- [ ] All required fields saved
- [ ] Optional fields nullable

### Email (Feedback form)
- [ ] Confirmation email sent to user
- [ ] Admin notification sent
- [ ] Emails have proper HTML formatting
- [ ] User's feedback quoted in email
- [ ] Admin gets full details + timestamp
- [ ] Emails arrive within 2 minutes
- [ ] No SMTP errors in logs

### Error Cases
- [ ] Invalid email rejected
- [ ] Missing fields rejected
- [ ] Validation messages show
- [ ] Network errors handled
- [ ] Server errors handled gracefully

---

## 🔍 Verification Commands

### Check API Endpoint
```bash
curl -X POST https://app.dailydiary-mzm.com/api/feedback/submit \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test",
    "email": "test@example.com",
    "subject": "Test",
    "message": "Test message"
  }'
```

### Check Feedback Table
```sql
SELECT * FROM feedback ORDER BY created_at DESC LIMIT 5;
```

### Check SMTP Connection
```bash
# From terminal:
telnet smtp.gmail.com 587
```

---

## 📋 Test Results Template

```
DATE: 2024-10-27
TESTER: [Your Name]

FEEDBACK FORM:
  - Form displays: ✓/✗
  - Validation works: ✓/✗
  - Submission succeeds: ✓/✗
  - Database saves: ✓/✗
  - User email sent: ✓/✗ (time: ___)
  - Admin email sent: ✓/✗ (time: ___)

ISSUES FOUND:
  1. ...
  2. ...

NOTES:
  ...
```

---

## 🎯 Final Checklist Before Production

- [ ] All forms working
- [ ] All emails sending
- [ ] Database entries created
- [ ] No console errors
- [ ] No server errors
- [ ] Mobile responsive
- [ ] Error handling working
- [ ] Email formatting correct
- [ ] RLS policies enforced
- [ ] Rate limiting configured (if needed)

---

## 📞 Troubleshooting

### Form not submitting
- Check network tab (errors?)
- Check browser console
- Check Vercel server logs
- Check database connection

### Email not sending
- Verify SMTP credentials in Vercel
- Check email spam folder
- Verify SMTP_FROM address is authorized
- Check server logs for SMTP errors

### Database not saving
- Check RLS policies
- Check user permissions
- Verify table structure
- Check Supabase logs

---

**Next Step**: Run through each test and report results! 📊

