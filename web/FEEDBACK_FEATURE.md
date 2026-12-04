# Feedback Feature Implementation Guide

## Overview
This document describes the complete feedback and suggestion feature added to the Daily Diary MZM application, along with the email system configuration.

### In-app feedback history and Super Admin replies

The existing feedback form now associates each submission with the authenticated profile and its registered firm. Firm users can view their submissions and replies at `/feedback`. Platform Super Admins can inspect submissions and save replies in the Feedback Receiver tab under `/admin`.

Apply the additive migration `supabase/migrations/20261204000000_feedback_replies.sql` after the original feedback table migration. It adds firm/reply fields and replaces the legacy feedback policies with profile-verified Super Admin and owner-only access. The original form submission email notifications remain optional.

---

## 1. EMAIL CONFIGURATION

### Email Address Update
- **File**: `web/lib/siteConfig.ts`
- **Change**: Updated `SITE.email` from `"muhammad.zahid.muneer@outlook.com"` to `"dailydiary.mzm@gmail.com"`
- **Impact**: All email references throughout the app now use the new email address automatically

### Email References in App
The new email is used in:
- Help & Support page (`/help`)
- Contact page (`/contact`)
- Public footer (all pages)
- Feedback submission notifications
- User confirmations

---

## 2. FEEDBACK DATABASE SCHEMA

### Migration File
- **File**: `supabase/migrations/20261027000000_feedback_table.sql`

### Table Structure
```sql
feedback (
  id UUID - primary key
  user_id UUID - references auth.users (nullable for anonymous feedback)
  name TEXT - user's name
  email TEXT - user's email
  subject TEXT - feedback subject
  message TEXT - main feedback message
  suggestions TEXT - optional suggestions
  status TEXT - 'new', 'read', or 'responded' (default: 'new')
  created_at TIMESTAMP - creation timestamp
  updated_at TIMESTAMP - last update timestamp
)
```

### Security (Row Level Security)
- Users can only read their own feedback
- Admins/super_admins can read all feedback
- Users can submit their own feedback
- Admins can update feedback status

### Indexes
- `idx_feedback_user_id` - for user queries
- `idx_feedback_created_at` - for chronological queries
- `idx_feedback_status` - for filtering by status

---

## 3. BACKEND API

### Feedback Submission Endpoint
- **File**: `web/app/api/feedback/submit/route.ts`
- **Method**: `POST /api/feedback/submit`
- **Request Body**:
  ```json
  {
    "name": "User Name",
    "email": "user@example.com",
    "subject": "Feedback Subject",
    "message": "Detailed feedback message",
    "suggestions": "Optional suggestions" // optional
  }
  ```

### Response
**Success (201)**:
```json
{
  "success": true,
  "message": "Feedback submitted successfully",
  "feedbackId": "uuid"
}
```

**Error (400/500)**:
```json
{
  "error": "Error message describing what went wrong"
}
```

### Email Notifications
The API sends two emails:

#### 1. User Confirmation Email
- Sent to user's email
- Subject: "Thank you for your feedback - Daily Diary MZM"
- Includes their submitted feedback
- Confirms response timeframe (24-48 hours)

#### 2. Admin Notification Email
- Sent to `FEEDBACK_EMAIL` env var or `dailydiary.mzm@gmail.com`
- Subject: "New Feedback: {subject}"
- Includes all feedback details
- Includes user info and feedback ID

### Environment Variables Required
```env
# Email Configuration (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_SECURE=false
SMTP_FROM=your-email@gmail.com

# Feedback Email
FEEDBACK_EMAIL=dailydiary.mzm@gmail.com
```

**Note**: If SMTP credentials are not configured, feedback will still be saved to database but email notifications will not be sent.

---

## 4. FRONTEND COMPONENTS

### FeedbackForm Component
- **File**: `web/components/feedback/FeedbackForm.tsx`
- **Props**:
  - `onSuccess?: () => void` - Callback after successful submission
  - `variant?: "light" | "dark"` - Theme variant
- **Features**:
  - Form fields: name, email, subject, message, suggestions
  - Pre-fills name/email from authenticated user
  - Submission to `/api/feedback/submit`
  - Loading states and error handling
  - Success confirmation message
  - Toast notifications for feedback
  - Support for light/dark variants

### FeedbackModal Component
- **File**: `web/components/feedback/FeedbackModal.tsx`
- **Props**:
  - `open: boolean` - Modal visibility
  - `onClose: () => void` - Close handler
- **Usage**: Embed in pages for quick feedback submission
- **Example**:
  ```tsx
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Send Feedback</button>
      <FeedbackModal open={open} onClose={() => setOpen(false)} />
    </>
  );
  ```

---

## 5. USER-FACING PAGES

### Feedback Page
- **Route**: `/feedback`
- **File**: `web/app/feedback/page.tsx`
- **Features**:
  - Full feedback form
  - Benefits cards explaining feedback value
  - Comprehensive FAQ section
  - Guidance for users
  - Protected by RouteGuard (authenticated users only)

### Help & Support Page Updates
- **Route**: `/help`
- **File**: `web/app/help/page.tsx`
- **New Section**: "Send Feedback & Suggestions"
- **Features**:
  - Quick feedback button (opens modal)
  - Link to full feedback page
  - Integration with FeedbackModal component

---

## 6. NAVIGATION

### More Menu Integration
- **File**: `web/app/more/page.tsx`
- **New Item**: "Send Feedback" with Lightbulb icon
- **Link**: `/feedback`

### Sidebar Navigation
- **File**: `web/components/layout/navItems.ts`
- **Addition**: Added to `SIDEBAR_NAV` array
- **Properties**:
  - key: `"feedback"`
  - href: `"/feedback"`
  - icon: `"Lightbulb"`
  - section: `"more"`

---

## 7. TRANSLATIONS

### English Translations
- **File**: `web/i18n/locales/en.json`
- **New Keys** (under `feedback` namespace):
  - Form labels and placeholders
  - Success messages
  - FAQ content
  - Navigation labels
  - Modal descriptions

### Urdu Translations
- **File**: `web/i18n/locales/ur.json`
- **Status**: Ready for Urdu translations
- **Keys**: Same structure as English

---

## 8. DEPENDENCIES

### New Package Added
- **Package**: `nodemailer@^6.9.13`
- **Dev Package**: `@types/nodemailer@^6.4.15`
- **Purpose**: SMTP email sending functionality
- **Installation**: `npm install` or `npm ci`

---

## 9. TESTING CHECKLIST

### Form Validation
- [ ] All required fields show validation errors when empty
- [ ] Email field validates email format
- [ ] Form prevents submission with errors

### Form Submission
- [ ] Form submits successfully with valid data
- [ ] Loading state displays during submission
- [ ] Success message appears after submission
- [ ] Form resets after successful submission

### Email Notifications
- [ ] User receives confirmation email
- [ ] Admin receives notification email
- [ ] Emails contain correct user information
- [ ] Feedback is saved to database even if email fails

### Navigation
- [ ] Feedback link appears in More menu
- [ ] Feedback link appears in sidebar (desktop)
- [ ] Clicking link navigates to `/feedback` page
- [ ] Help page shows feedback button and link

### Modal Integration
- [ ] Help page opens feedback modal on button click
- [ ] Modal closes on successful submission
- [ ] Modal has proper dark/light styling

### Database
- [ ] Feedback records are created in database
- [ ] User ID is correctly associated
- [ ] Status is set to 'new'
- [ ] Timestamps are set correctly

---

## 10. DEPLOYMENT NOTES

### Pre-Deployment
1. Configure SMTP email credentials in environment
2. Run database migration: `supabase migration up 20261027000000_feedback_table`
3. Install dependencies: `npm install`

### Post-Deployment
1. Test feedback form submission
2. Verify emails are being sent
3. Check database for feedback records
4. Monitor for SMTP errors in logs

### Production Setup
```bash
# Apply migration
supabase migrations deploy

# Install dependencies
npm ci

# Build
npm run build

# Start
npm run start
```

---

## 11. FUTURE ENHANCEMENTS

Possible improvements:
- [ ] Add attachment support for feedback files
- [x] Create admin dashboard to view/respond to feedback
- [ ] Add feedback categories/tags
- [ ] Implement email templates for better styling
- [ ] Add rate limiting to prevent spam
- [ ] Create automated feedback digest emails
- [ ] Add feedback analytics and sentiment analysis
- [ ] Integrate with ticket tracking system

---

## 12. FILE MANIFEST

### New Files Created
```
web/components/feedback/
  ├── FeedbackForm.tsx
  └── FeedbackModal.tsx

web/app/
  └── feedback/
      └── page.tsx

web/app/api/
  └── feedback/
      └── submit/
          └── route.ts

supabase/migrations/
  └── 20261027000000_feedback_table.sql

web/FEEDBACK_FEATURE.md (this file)
```

### Modified Files
```
web/lib/siteConfig.ts - Updated email
web/app/help/page.tsx - Added feedback section
web/app/more/page.tsx - Added feedback menu item
web/components/layout/navItems.ts - Added feedback nav item
web/i18n/locales/en.json - Added translations
web/package.json - Added nodemailer dependency
```

---

## 13. SUPPORT & TROUBLESHOOTING

### Common Issues

**Issue**: Emails not sending
- **Solution**: Check SMTP credentials in environment variables
- **Alternative**: Feedback still saves to database, emails are optional

**Issue**: Feedback form won't submit
- **Solution**: Check browser console for errors, verify API endpoint is accessible
- **Check**: Ensure user is authenticated (RouteGuard prevents anonymous access)

**Issue**: Database migration fails
- **Solution**: Check Supabase connection, verify migration syntax
- **Reset**: Can safely re-run migration if idempotent

**Issue**: Translation keys missing
- **Solution**: Add missing keys to en.json and ur.json
- **Format**: Use dot notation for nested keys

---

## Questions or Issues?

Contact: dailydiary.mzm@gmail.com

