# Ad Monetization System - Deployment Checklist

## Pre-Deployment (30 minutes)

### Code Validation
- [ ] Run validation script
  ```bash
  cd /home/ubuntu/youtube-automation-agent
  node validate-ad-implementation.js
  ```
  Expected: All checks pass (100%)

- [ ] Check TypeScript compilation (mobile)
  ```bash
  cd examiq-studio-mobile
  npm run typecheck
  ```
  Expected: No errors

- [ ] Check server syntax
  ```bash
  cd server
  node -c routes/billing.js
  node -c saas-db.js
  ```
  Expected: No syntax errors

### Database Verification
- [ ] Backup existing database
  ```bash
  cp server/data/saas.db server/data/saas.db.backup.$(date +%s)
  ```

- [ ] Verify database schema
  ```bash
  sqlite3 server/data/saas.db ".tables"
  ```
  Expected: See `ad_telemetry` table

- [ ] Check ad_telemetry table structure
  ```bash
  sqlite3 server/data/saas.db ".schema ad_telemetry"
  ```
  Expected: All columns present

### File Verification
- [ ] Verify all new files exist
  ```bash
  ls -la server/routes/billing.js
  ls -la examiq-studio-mobile/hooks/useAdReward.ts
  ls -la examiq-studio-mobile/components/AdRewardModal.tsx
  ```
  Expected: All files present

- [ ] Verify file permissions
  ```bash
  stat server/routes/billing.js | grep Access
  ```
  Expected: Readable by node process

---

## Deployment (30 minutes)

### Step 1: Stop Server (5 min)
```bash
# SSH into Oracle VM
ssh ubuntu@smartstudyplus2.duckdns.org

# Check current status
pm2 status

# Stop server gracefully
pm2 stop examiq-server
sleep 5

# Verify stopped
pm2 status
```

Expected: examiq-server shows "stopped"

### Step 2: Update Backend (5 min)
```bash
# Navigate to server directory
cd /home/ubuntu/youtube-automation-agent/server

# Verify billing.js is updated
grep -c "ad-reward/claim" routes/billing.js
```

Expected: Output shows "1" (endpoint exists)

### Step 3: Initialize Database (5 min)
```bash
# Initialize ad_telemetry table
node -e "require('./saas-db').initSaasDb().then(() => console.log('✅ DB initialized'))"
```

Expected: "✅ DB initialized"

### Step 4: Start Server (5 min)
```bash
# Start server
pm2 start ecosystem.config.js --name examiq-server

# Wait for startup
sleep 10

# Check status
pm2 status

# Check logs
pm2 logs examiq-server --lines 20
```

Expected: examiq-server shows "online"

### Step 5: Verify Health (5 min)
```bash
# Test health endpoint
curl https://smartstudyplus2.duckdns.org/api/health

# Expected response:
# {
#   "ok": true,
#   "service": "examiq-studio-server",
#   "authRequired": true,
#   ...
# }
```

Expected: HTTP 200, "ok": true

---

## Post-Deployment Verification (30 minutes)

### Endpoint Testing
- [ ] Test ad session endpoint
  ```bash
  curl -X POST https://smartstudyplus2.duckdns.org/api/billing/ad-reward/session \
    -H "Authorization: Bearer <USER_TOKEN>" \
    -H "Content-Type: application/json" \
    -d '{"adUnit":"rewarded-test"}'
  ```
  Expected: HTTP 200, returns nonce

- [ ] Test ad metrics endpoint (admin)
  ```bash
  curl https://smartstudyplus2.duckdns.org/api/billing/admin/ad-metrics \
    -H "Authorization: Bearer <ADMIN_TOKEN>"
  ```
  Expected: HTTP 200, returns metrics object

- [ ] Test direct ad endpoint (should fail)
  ```bash
  curl -X POST https://smartstudyplus2.duckdns.org/api/billing/ad-reward \
    -H "Authorization: Bearer <USER_TOKEN>" \
    -H "Content-Type: application/json"
  ```
  Expected: HTTP 410, "Direct ad credit claiming is disabled"

### Database Verification
- [ ] Check telemetry table created
  ```bash
  sqlite3 server/data/saas.db "SELECT COUNT(*) FROM ad_telemetry;"
  ```
  Expected: Returns 0 (empty table)

- [ ] Check indexes created
  ```bash
  sqlite3 server/data/saas.db ".indices ad_telemetry"
  ```
  Expected: Shows idx_ad_telemetry_user and idx_ad_telemetry_event

- [ ] Check nonce table still works
  ```bash
  sqlite3 server/data/saas.db "SELECT COUNT(*) FROM ad_reward_nonces;"
  ```
  Expected: Returns number (existing nonces)

### Log Verification
- [ ] Check for errors in logs
  ```bash
  pm2 logs examiq-server --lines 100 | grep -i error
  ```
  Expected: No errors related to ad-reward

- [ ] Check for warnings
  ```bash
  pm2 logs examiq-server --lines 100 | grep -i warn
  ```
  Expected: No warnings related to ad-reward

---

## Mobile Build & Testing (1 hour)

### Build APK
- [ ] Build preview APK
  ```bash
  cd examiq-studio-mobile
  eas build --platform android --profile preview
  ```
  Expected: Build succeeds, APK generated

- [ ] Download APK
  ```bash
  # Wait for build to complete
  # Download from EAS dashboard or use:
  eas build:list --platform android --limit 1
  ```

### Install on Device
- [ ] Connect Android device via USB
  ```bash
  adb devices
  ```
  Expected: Device listed

- [ ] Install APK
  ```bash
  adb install -r path/to/app.apk
  ```
  Expected: "Success"

### Test Free User Flow
- [ ] Create free user account
  - Open app
  - Register with test email
  - Verify account created

- [ ] Check dashboard
  - [ ] See "+1 Ad" button in plan strip
  - [ ] See "2 ads left today" indicator
  - [ ] See "2 credits" remaining

- [ ] Test ad session
  - [ ] Tap "+1 Ad" button
  - [ ] See ad modal open
  - [ ] See "Loading Rewarded Ad" state
  - [ ] See "Watch Ad for +1 Credit" button

- [ ] Test ad loading
  - [ ] Tap "Watch Ad for +1 Credit"
  - [ ] See "Ad Playing" state
  - [ ] Ad should load (test ad)

- [ ] Test ad completion
  - [ ] Watch test ad to completion
  - [ ] See "Credit Added!" success state
  - [ ] Tap "Continue"
  - [ ] Modal closes
  - [ ] Dashboard shows 3 credits (was 2)

- [ ] Test cooldown
  - [ ] Tap "+1 Ad" again immediately
  - [ ] See "30 second cooldown" message
  - [ ] Button disabled for 30 seconds

- [ ] Test daily limit
  - [ ] Wait for cooldown
  - [ ] Tap "+1 Ad" again
  - [ ] Watch second ad
  - [ ] See "Credit Added!" again
  - [ ] Dashboard shows 4 credits
  - [ ] Tap "+1 Ad" third time
  - [ ] See "Daily limit reached" error
  - [ ] See "Buy Plan" CTA

### Test Paid User Flow
- [ ] Create paid user account
  - [ ] Register with test email
  - [ ] Manually activate Bronze plan (admin)
  - [ ] Verify plan active

- [ ] Check dashboard
  - [ ] "+1 Ad" button NOT visible
  - [ ] See "Bronze • 1/1 left today" instead
  - [ ] No ad reward section

### Test Admin Account
- [ ] Login as admin
  - [ ] Use admin credentials
  - [ ] Verify admin role

- [ ] Check dashboard
  - [ ] "+1 Ad" button NOT visible
  - [ ] See "Admin Unlimited • All Active"
  - [ ] No ad reward section

---

## Server Monitoring (Ongoing)

### Daily Checks
- [ ] Check server health
  ```bash
  curl https://smartstudyplus2.duckdns.org/api/health
  ```

- [ ] Check ad metrics
  ```bash
  curl https://smartstudyplus2.duckdns.org/api/billing/admin/ad-metrics \
    -H "Authorization: Bearer <ADMIN_TOKEN>"
  ```

- [ ] Check error logs
  ```bash
  pm2 logs examiq-server --lines 50 | grep -i error
  ```

### Weekly Checks
- [ ] Review ad telemetry
  ```bash
  sqlite3 server/data/saas.db \
    "SELECT event_type, COUNT(*) FROM ad_telemetry GROUP BY event_type;"
  ```

- [ ] Check for replay attempts
  ```bash
  sqlite3 server/data/saas.db \
    "SELECT COUNT(*) FROM ad_telemetry WHERE event_type='replay_attempt';"
  ```

- [ ] Review user feedback
  - Check support emails
  - Check WhatsApp messages
  - Check app reviews

### Monthly Checks
- [ ] Generate revenue report
  ```bash
  sqlite3 server/data/saas.db \
    "SELECT COUNT(*) as credits_granted FROM ad_telemetry WHERE event_type='reward_claimed' AND status='success';"
  ```

- [ ] Analyze metrics
  - Fill rate trend
  - Completion rate trend
  - Replay attempt rate
  - Free-to-paid conversion

- [ ] Plan optimizations
  - Adjust ad frequency if needed
  - Update upgrade CTA copy
  - Consider new features

---

## Rollback Plan (If Issues)

### Quick Rollback (5 minutes)
```bash
# Stop server
pm2 stop examiq-server

# Restore backup
cp server/data/saas.db.backup.<timestamp> server/data/saas.db

# Revert billing.js to previous version
git checkout HEAD~1 server/routes/billing.js

# Start server
pm2 start ecosystem.config.js --name examiq-server

# Verify
curl https://smartstudyplus2.duckdns.org/api/health
```

### Full Rollback (15 minutes)
```bash
# Stop server
pm2 stop examiq-server

# Restore database backup
cp server/data/saas.db.backup.<timestamp> server/data/saas.db

# Revert all changes
git checkout HEAD~1 server/routes/billing.js
git checkout HEAD~1 server/saas-db.js

# Remove mobile files (if deployed)
rm examiq-studio-mobile/hooks/useAdReward.ts
rm examiq-studio-mobile/components/AdRewardModal.tsx

# Start server
pm2 start ecosystem.config.js --name examiq-server

# Verify
curl https://smartstudyplus2.duckdns.org/api/health
```

---

## Success Criteria

### Immediate (Day 1)
- [ ] Server health check passes
- [ ] All endpoints respond correctly
- [ ] No errors in logs
- [ ] Database initialized
- [ ] APK builds successfully
- [ ] Free user can start ad session
- [ ] Free user can watch test ad
- [ ] Credit added to account
- [ ] Paid user doesn't see ad button
- [ ] Admin doesn't see ad button

### Short-term (Week 1)
- [ ] 100+ free users see ad button
- [ ] 50+ users watch at least 1 ad
- [ ] 0 replay attempts detected
- [ ] 0 critical errors in logs
- [ ] Fill rate >80%
- [ ] Completion rate >85%

### Medium-term (Month 1)
- [ ] 500+ total ad sessions
- [ ] 80%+ fill rate
- [ ] 85%+ completion rate
- [ ] 5%+ free-to-paid conversion
- [ ] $100+ ad revenue
- [ ] 0 security issues

---

## Troubleshooting

### Issue: Server won't start
```bash
# Check logs
pm2 logs examiq-server

# Check syntax
node -c server/routes/billing.js
node -c server/saas-db.js

# Check database
sqlite3 server/data/saas.db ".tables"

# Restart
pm2 restart examiq-server
```

### Issue: Ad session endpoint returns 500
```bash
# Check logs
pm2 logs examiq-server | grep "ad-reward"

# Check database
sqlite3 server/data/saas.db "SELECT COUNT(*) FROM ad_reward_nonces;"

# Check user exists
sqlite3 server/data/saas.db "SELECT * FROM users WHERE email='test@example.com';"
```

### Issue: Ad modal doesn't appear on mobile
```bash
# Check APK build
eas build:list --platform android

# Check logs
adb logcat | grep -i "ad\|reward"

# Rebuild APK
eas build --platform android --profile preview
```

### Issue: Replay attempt not detected
```bash
# Check telemetry
sqlite3 server/data/saas.db \
  "SELECT * FROM ad_telemetry WHERE event_type='replay_attempt';"

# Check nonce status
sqlite3 server/data/saas.db \
  "SELECT * FROM ad_reward_nonces WHERE status='claimed';"
```

---

## Support Contacts

- **Admin Email**: ankitdoi82@gmail.com
- **Admin WhatsApp**: +91 8239512145
- **Server**: https://smartstudyplus2.duckdns.org
- **UPI ID**: ankitdoi82@oksbi

---

## Sign-Off

- [ ] Pre-deployment checks completed
- [ ] Deployment completed successfully
- [ ] Post-deployment verification passed
- [ ] Mobile testing completed
- [ ] Monitoring setup confirmed
- [ ] Rollback plan documented
- [ ] Team notified

**Deployed By**: ___________________
**Date**: ___________________
**Time**: ___________________
**Status**: ✅ LIVE

---

**End of Deployment Checklist**
