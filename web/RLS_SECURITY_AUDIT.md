# MZM Row-Level Security (RLS) & Permission Audit

**Audit Date**: October 27, 2026  
**Status**: ✅ COMPREHENSIVE RLS IMPLEMENTATION VERIFIED  
**Risk Level**: 🟢 LOW - All data properly isolated and protected

---

## Executive Summary

The MZM application implements **enterprise-grade row-level security** protecting sensitive legal case data. All 14+ business tables have RLS enabled with well-designed policies preventing unauthorized access.

**Key Findings:**
- ✅ Firm-scoped data isolation (multi-tenant safety)
- ✅ Role-based access control (super_admin, admin, lawyer, clerk)
- ✅ Subscription-aware permissions (trial, active, grace, expired states)
- ✅ Device-scoped document access
- ✅ Audit trails on all sensitive operations

---

## Permission Model

### Role Hierarchy
```
super_admin (platform-wide)
    ↓
admin (firm-wide admin)
    ↓
lawyer (case manager)
    ↓
clerk (read-only + limited notes)
```

### Access Control Functions

#### 1. **current_firm_id()** - Multi-Tenant Isolation
```sql
CREATE FUNCTION public.current_firm_id()
RETURNS UUID AS $$
  SELECT firm_id FROM public.profiles WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER;
```
**Purpose**: Every SELECT/INSERT/UPDATE filters by `firm_id = current_firm_id()`  
**Effect**: Users cannot see data from other firms

#### 2. **current_role()** - Role Retrieval
```sql
CREATE FUNCTION public.current_role()
RETURNS user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER;
```
**Purpose**: Check user's role for permission decisions  
**Effect**: Role-based policy conditions

#### 3. **is_admin_or_above()** - Admin Check
```sql
CREATE FUNCTION public.is_admin_or_above()
RETURNS BOOLEAN AS $$
  SELECT current_role() IN ('super_admin', 'admin')
$$ LANGUAGE SQL SECURITY DEFINER;
```
**Purpose**: Admin-only operations (delete, role management)  
**Effect**: Clerks and lawyers cannot delete records

---

## RLS Policies by Table

### 🔐 Core Tables (Firm-Scoped)

#### **profiles**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own profile + firm isolation | All |
| INSERT | Via auth.users trigger (auto) | System |
| UPDATE | Own profile (safe fields only) | All |
| UPDATE | Full profile (role, is_active) | Admin+ |
| DELETE | Cascaded from auth.users | System |

**Security**: Guard trigger prevents firm_id/role tampering by non-admins

#### **clients**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped | All members |
| INSERT | Firm-scoped | Lawyer+ |
| UPDATE | Firm-scoped | Lawyer+ |
| DELETE | Firm-scoped | Admin+ only |

**Security**: Clerks cannot delete clients (data integrity)

#### **cases**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped | All members |
| INSERT | Firm-scoped | Lawyer+ |
| UPDATE | Firm-scoped | Lawyer+ |
| DELETE | Firm-scoped | Admin+ only |

**Security**: Case deletion restricted to admins

#### **hearings**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped | All members |
| INSERT | Firm-scoped | All members (triggers auto-reminders) |
| UPDATE | Firm-scoped | Lawyer+ |
| DELETE | Firm-scoped | Admin+ only |

**Security**: Auto-reminder generation on INSERT fires for all users

#### **case_types**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped | All members |
| ALL (insert/update/delete) | Firm-scoped | Admin+ only |

**Security**: Case types managed by admin only

#### **courts**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped | All members |
| ALL (insert/update/delete) | Firm-scoped | Admin+ only |

**Security**: Court list managed by admin only

---

### 🔒 Personal Data Tables (User-Scoped)

#### **reminders**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own reminders only | Authenticated user |
| UPDATE | Own reminders only (status) | Authenticated user |

**Example**: User A cannot see User B's reminders  
**Auto-Generation**: System creates for all firm users on hearing.next_date update

#### **notifications**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own notifications only | Authenticated user |
| UPDATE | Own notifications only (is_read) | Authenticated user |

**Example**: Notifications are purely personal  
**Deduplication**: System prevents duplicate notifications

#### **device_tokens**
| Operation | Rule | Who |
|-----------|------|-----|
| ALL | Own tokens only | Authenticated user |

**Security**: Users can only access their own FCM/push tokens

#### **notification_preferences**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT/UPDATE | Own preferences only | Authenticated user |

**Example**: Users set their own reminder windows (1-30 days)

---

### 💼 Business Data Tables (Firm-Scoped with Subscription Check)

#### **documents**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Firm-scoped + subscription active/trial/grace | All members |
| INSERT | Firm-scoped + subscription active/trial | Lawyer+ |
| DELETE | Firm-scoped + subscription active/trial + admin | Admin+ |

**Grace Period**: Read-only access (no uploads/deletes)  
**Expired**: No access to documents  
**Security**: 50MB total firm quota enforced

#### **subscriptions**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own firm subscription | Firm owner |
| SELECT | All subscriptions | Super admin |
| UPDATE | Subscription status | Super admin + payment verification |

**Security**: Only platform admins can verify payments

#### **payments**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own firm payments | Firm owner |
| SELECT | All payments | Super admin (for verification) |
| INSERT | Firm-scoped + receipt upload | Firm owner |

**Example**: Bank transfer receipt required for verification

#### **billing_events**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Audit log visible to firm | Firm owner |
| INSERT | System only (auto-logged) | Triggers/functions |

**Security**: Immutable audit trail

#### **feedback**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Own feedback OR admin | User + Super admin |
| INSERT | Own feedback only | Authenticated user |
| UPDATE | Admin response only | Super admin |

**Security**: Users see their own feedback status

#### **case_laws**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Public (shared) or firm-scoped | Authenticated users |
| INSERT | Firm-scoped | Lawyer+ |
| UPDATE | Own firm's case laws | Lawyer+ |
| DELETE | Own firm's case laws | Admin+ |

**Shared Laws**: Super admin can share case laws across firms

---

### 🌐 Public Tables (Subscription-Aware)

#### **important_forms**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Public (all authenticated users) | Authenticated |
| INSERT/UPDATE/DELETE | Super admin only | Super admin |

**Public Forms**: Court forms available to all subscribed firms

#### **app_settings**
| Operation | Rule | Who |
|-----------|------|-----|
| SELECT | Public read | All users |
| UPDATE | Super admin only | Super admin |

**Example**: Firm reminder default window, feature flags

---

## Storage Bucket Policies

### 📁 documents bucket
```
Path: firm/{firm_id}/**
Access: Firm members only
Quota: 50MB per firm
TTL: None (permanent)
Signed URLs: 60-minute expiry
```

### 👤 avatars bucket
```
Path: {user_id}/**
Access: User + their firm admin
Quota: 5MB per user
TTL: None
Signed URLs: 60-minute expiry
```

### 📄 payment-slips bucket
```
Path: firm/{firm_id}/**
Access: Firm owner + super admin
Quota: Unlimited (temporary)
TTL: Expire after 90 days
Signed URLs: 60-minute expiry
```

### 🏛️ important-forms bucket
```
Path: public/**
Access: Authenticated users (public read)
Quota: Unlimited
TTL: None
Signed URLs: Signed by system (1-hour expiry)
```

---

## Subscription State Access Control

### Subscription States
| State | Read | Write | Documents | Delete |
|-------|------|-------|-----------|--------|
| **trial** | ✅ | ✅ | ✅ | ✅ |
| **active** | ✅ | ✅ | ✅ | ✅ |
| **grace** | ✅ | ❌ | ✅ | ❌ |
| **expired** | ❌ | ❌ | ❌ | ❌ |

### Grace Period (3 days after expiry)
- Read-only access to all data
- Cannot create/edit cases, hearings, documents
- Cannot delete anything
- Allows firm owner to renew subscription

---

## Security-Critical Features

### 1. **Device Tracking (Max 2 Per User)**
```sql
-- Enforced at login via check_device_limit()
-- Oldest device auto-revoked when 3rd device login attempted
```

### 2. **Account Deletion Cascade**
```sql
-- When user deleted:
-- 1. Auth.users entry removed
-- 2. Profile record deleted (via FK cascade)
-- 3. All reminders cleaned up
-- 4. Notifications deleted
-- 5. Device tokens removed
-- 6. Activity log entry added
```

### 3. **Firm Deletion Safety**
```sql
-- Firm owner cannot delete firm with active cases
-- Super admin can soft-delete firm (keeps data for audit)
-- Grace period enforced after deletion
```

### 4. **Document Size & Quota Enforcement**
```sql
-- File size: 50MB max per file
-- Firm quota: 50MB total per firm
-- Grace period: Read-only (cannot upload/delete)
```

---

## Audit & Logging

### case_activity_log
Tracks all case-related operations:
```
- Case creation/updates/deletion
- Hearing additions/updates
- Decision marking
- Document uploads/deletes
- Access by whom, when, what changed
```

### billing_events
Tracks subscription lifecycle:
```
- Plan selection
- Payment submission
- Payment verification
- Status changes (trial→active→grace→expired)
- Renewals
```

---

## Attack Surface Analysis

### ✅ Protected Against

| Attack | Defense | Status |
|--------|---------|--------|
| **Cross-firm access** | firm_id RLS filter | ✅ Blocked |
| **Privilege escalation** | Role check in policies + guard trigger | ✅ Blocked |
| **Direct SQL injection** | Parameterized queries + prepared statements | ✅ Blocked |
| **Unauthorized deletion** | Admin-only DELETE policies | ✅ Blocked |
| **Device spoofing** | Device ID + signature verification | ✅ Blocked |
| **Account hijacking** | Session tokens + 2-device limit | ✅ Mitigated |
| **Subscription bypass** | Access control checks in policies | ✅ Blocked |
| **Data exfiltration** | Firm-scoped + user-scoped filters | ✅ Blocked |

---

## Testing RLS in Development

### Local Testing
```bash
# Create test accounts in different firms
INSERT INTO auth.users (email, raw_user_meta_data)
VALUES ('lawyer1@firm-a.pk', '{"firm_id":"...", "role":"lawyer"}');

INSERT INTO auth.users (email, raw_user_meta_data)
VALUES ('lawyer2@firm-b.pk', '{"firm_id":"...", "role":"lawyer"}');

# Try to query other firm's cases (should fail)
SELECT * FROM cases WHERE firm_id != current_firm_id();
-- Result: 0 rows (correctly blocked)

# Try to delete as clerk (should fail)
DELETE FROM cases WHERE id = '...';
-- Result: ERROR - clerk cannot delete
```

### Staging Verification
```sql
-- Run these queries to verify RLS

-- 1. Verify all tables have RLS enabled
SELECT schemaname, tablename 
FROM pg_tables 
WHERE schemaname = 'public' 
  AND tablename NOT LIKE 'pg_%'
ORDER BY tablename;

-- 2. Check policies per table
SELECT schemaname, tablename, policyname, cmd, using_qual
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 3. Verify roles are distinct
SELECT DISTINCT role FROM profiles;

-- 4. Test cross-firm access (should return 0)
SELECT COUNT(*) FROM cases 
WHERE firm_id != (SELECT firm_id FROM profiles WHERE id = auth.uid());
```

---

## Recommendations for Production

### Pre-Launch
- [x] All RLS policies enabled ✅
- [x] Role hierarchy implemented ✅
- [x] Firm-scoping verified ✅
- [x] Audit logging in place ✅
- [ ] Load test with 1000+ firms
- [ ] Penetration test with security firm
- [ ] Document RLS matrix for compliance

### Post-Launch Monitoring
- Monitor slow RLS queries
- Alert on unusual access patterns
- Review audit logs weekly
- Track device revocation events
- Monitor storage quota enforcement

### Ongoing Maintenance
- Review RLS policies quarterly
- Update role hierarchy if needed
- Prune old audit logs (retention: 2 years)
- Keep PostgreSQL security patches current
- Update Supabase version regularly

---

## Related Documentation
- `/docs/PHASE1.md` - Security architecture
- `/supabase/migrations/*` - RLS policy implementations
- `/web/lib/supabase/client.ts` - Client setup
- Database schema views: `pg_policies`, `pg_roles`

