# Smart Study Plus 2 Studio - Ad-Based Earning System Implementation

## Overview

Complete ad-based monetization system for Android/Expo React Native SaaS with:
- Rewarded ads (2 per day max)
- Server-side nonce verification
- Fraud prevention & replay protection
- Full audit logging & telemetry
- Admin dashboard metrics
- IST timezone support

---

## Phase 1: Backend Database & Telemetry ✅

### Files Modified
- `server/saas-db.js`

### Changes
1. **New Table: `ad_telemetry`**
   - Tracks all ad events (session_issued, ad_loaded, ad_shown, ad_completed, reward_claimed, replay_attempt)
   - Stores: user_id, ad_unit, nonce, event_type, status, reward_amount, error_code, app_version, build_type, platform, created_at
   - Indexes on user_id and event_type for fast queries

2. **New Functions**
   - `logAdTelemetry()` - Log ad events with full context
   - `getAdMetrics()` - Aggregate metrics (all-time, today, month)
     - Sessions issued, ads loaded/shown/completed
     - Rewards claimed, replay attempts
     - Fill rate, completion rate, reward rate
     - Credits granted

3. **Exports Updated**
   - Added `logAdTelemetry` and `getAdMetrics` to module.exports

---

## Phase 2: Enhanced Billing Routes ✅

### Files Modified
- `server/routes/billing.js`

### New Endpoints

#### User Endpoints
- `POST /api/billing/ad-reward/session`
  - Input: `{ adUnit?, appVersion?, buildType?, platform? }`
  - Output: `{ ok, nonce, expiresInSec: 600 }`
  - Logs: `session_issued` event
  - Validation: User account required (not admin)

- `POST /api/billing/ad-reward/claim`
  - Input: `{ nonce, adUnit?, appVersion?, buildType?, platform? }`
  - Output: `{ ok, entitlement }`
  - Logs: `reward_claimed` (success/failed) or `replay_attempt` (blocked)
  - Validation: Nonce ownership, expiry (10 min), daily limit (2/day), IST timezone
  - Atomic credit grant (exactly 1 credit, once)

#### Admin Endpoints
- `GET /api/billing/admin/ad-metrics`
  - Returns aggregated ad performance metrics
  - Requires admin role

### Fraud Prevention
1. **Nonce Binding**
   - Nonce tied to user_id + ad_unit
   - Nonce expires after 10 minutes
   - Nonce marked as 'claimed' after first successful use

2. **Replay Detection**
   - Checks nonce status before claiming
   - Logs replay attempts with error code 'REPLAY_DETECTED'
   - Returns 400 error on replay

3. **Daily Limit Enforcement**
   - Max 2 ad rewards per IST day
   - Checked atomically before credit grant
   - Returns 429 error when limit reached

4. **Telemetry Logging**
   - Every session, load, completion, claim, and error logged
   - Includes app version, build type, platform for debugging
   - Enables fraud detection and analytics

---

## Phase 3: Mobile Ad Reward Hook & Modal ✅

### Files Created

#### `examiq-studio-mobile/hooks/useAdReward.ts`
Custom React hook for ad lifecycle management:

**State**
```typescript
{
  isLoading: boolean;      // Ad loading
  isLoaded: boolean;       // Ad ready to show
  isClaiming: boolean;     // Processing reward claim
  error: string | null;    // Error message
  sessionNonce: string | null;
  lastAdTime: number;      // Timestamp of last ad
  cooldownMs: number;      // Remaining cooldown
}
```

**Methods**
- `startSession()` - Call server to get nonce (10 min expiry)
- `loadAd(nonce)` - Load Google rewarded ad
- `showAd(nonce, onReward)` - Show ad and handle reward event
- `reset()` - Clean up state and timers

**Cooldowns**
- 30 seconds after dismissed ad
- 5 minutes after ad load failure
- Prevents rapid-fire ad attempts

#### `examiq-studio-mobile/components/AdRewardModal.tsx`
Reusable modal component with 6 states:

1. **Unsupported** - Web/Expo Go not supported
2. **Loading** - Fetching nonce and loading ad
3. **Ready** - Ad loaded, ready to watch
4. **Showing** - Ad playing
5. **Success** - Credit granted, show confirmation
6. **Error** - Ad failed or claim failed

**Features**
- Clear CTA: "Watch Ad for +1 Credit"
- Secondary CTA: "Skip • Buy Plan Instead"
- Proper error messages
- Disabled close button during ad playback
- Automatic close on success

---

## Phase 4: Dashboard Integration (Partial)

### Existing Implementation in `examiq-studio-mobile/app/(tabs)/dashboard.tsx`

The dashboard already has:
- Ad modal trigger (`handleOpenRewardAd`)
- Ad limit check (`adRewardsLeftToday`)
- Plan strip showing ad button for free users
- Nonce-based session management
- Claim with telemetry

### Recommended Updates
Replace the existing ad modal with the new `AdRewardModal` component:

```typescript
import { AdRewardModal } from '@/components/AdRewardModal';

// In dashboard component:
<AdRewardModal
  visible={adModalVisible}
  entitlement={entitlement}
  onClose={() => setAdModalVisible(false)}
  onSuccess={(updatedEnt) => {
    setEntitlement(updatedEnt);
    Alert.alert('Success!', 'You earned +1 free video credit!');
  }}
/>
```

---

## Admin Dashboard Metrics (Future)

### Endpoint: `GET /api/billing/admin/ad-metrics`

**Response Structure**
```json
{
  "allTime": {
    "sessionsIssued": 1250,
    "adsLoaded": 1180,
    "adsShown": 1100,
    "adsCompleted": 980,
    "rewardsClaimed": 950,
    "replayAttempts": 5,
    "creditsGranted": 950,
    "fillRate": "93.2",
    "completionRate": "89.1",
    "rewardRate": "96.9"
  },
  "today": { ... },
  "month": { ... }
}
```

**Metrics to Display**
- Ad fill rate (ads shown / ads loaded)
- Completion rate (ads completed / ads shown)
- Reward rate (rewards claimed / ads completed)
- Replay attempts (fraud indicator)
- Credits granted (revenue proxy)
- Daily active ad users
- Free-to-paid conversion rate

---

## Security Architecture

### Server-Side Verification
1. **Nonce Validation**
   - Issued by server only
   - Bound to user_id + ad_unit
   - Expires after 10 minutes
   - Marked claimed after first use

2. **Replay Protection**
   - Nonce status checked before claim
   - Atomic update prevents race conditions
   - Logged as 'replay_attempt' event

3. **Daily Limit Enforcement**
   - Checked in `daily_usage` table
   - IST timezone for consistency
   - Atomic increment prevents double-counting

4. **Audit Trail**
   - Every event logged to `ad_telemetry`
   - Includes user context, app version, platform
   - Enables fraud detection and debugging

### Client-Side Guards
1. **Platform Check**
   - Rewarded ads only in APK/dev builds
   - Graceful fallback for Expo Go/web

2. **Cooldown Enforcement**
   - 30s after dismissed ad
   - 5m after load failure
   - Prevents rapid-fire attempts

3. **Nonce Expiry**
   - 10 minute window from issuance
   - Server validates on claim

---

## Testing Checklist

### Backend Tests
- [ ] Nonce issuance (valid, unexpired, user-bound)
- [ ] Nonce expiry (10 min timeout)
- [ ] Replay rejection (same nonce twice)
- [ ] User mismatch (nonce from different user)
- [ ] Daily ad limit (max 2/day IST)
- [ ] Exactly one credit grant (atomic)
- [ ] Free-plan credit consumption
- [ ] Paid-plan no-ad behavior
- [ ] Admin no-ad behavior
- [ ] Direct ad endpoint rejection (410)
- [ ] Ad load failure handling
- [ ] App backgrounded during ad
- [ ] Duplicate completion events
- [ ] IST midnight reset
- [ ] Dashboard entitlement refresh

### Mobile Tests
- [ ] Ad loads in dev build
- [ ] Ad shows in dev build
- [ ] Reward event fires
- [ ] Nonce claimed on server
- [ ] Credit added to dashboard
- [ ] Cooldown enforced
- [ ] Expo Go shows unsupported message
- [ ] Web shows unsupported message
- [ ] Network failure handling
- [ ] Ad timeout handling
- [ ] Ad dismissed early (no credit)
- [ ] Duplicate tap prevention

### Admin Tests
- [ ] Metrics endpoint returns data
- [ ] Fill rate calculated correctly
- [ ] Completion rate calculated correctly
- [ ] Replay attempts tracked
- [ ] Audit log entries created
- [ ] User detail shows ad history

---

## Deployment Steps

### 1. Database Migration
```bash
# On Oracle VM:
cd /home/ubuntu/youtube-automation-agent/server
node -e "require('./saas-db').initSaasDb().then(() => console.log('DB ready'))"
```

### 2. Backend Deployment
```bash
# Update billing.js with new endpoints
# Restart PM2:
pm2 restart examiq-server
pm2 logs examiq-server
```

### 3. Mobile Build
```bash
# In examiq-studio-mobile:
npm install  # Already has react-native-google-mobile-ads

# Build APK preview:
eas build --platform android --profile preview

# Test on device:
# - Install APK
# - Login as free user
# - Tap "+1 Ad" button
# - Watch test ad
# - Verify credit added
```

### 4. Verification
```bash
# Check server health:
curl https://smartstudyplus2.duckdns.org/api/health

# Check ad metrics:
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  https://smartstudyplus2.duckdns.org/api/billing/admin/ad-metrics

# Check telemetry:
sqlite3 server/data/saas.db "SELECT COUNT(*) FROM ad_telemetry;"
```

---

## Configuration

### Environment Variables (Already Set)
- `JWT_SECRET` - Used for nonce encryption
- `NODE_ENV` - Production mode
- `PORT` - 3001

### AdMob Configuration (Already Set in app.json)
```json
{
  "android": {
    "googleMobileAdsAppId": "ca-app-pub-3940256099942544~3347511713",
    "plugins": [
      ["react-native-google-mobile-ads", {
        "androidAppId": "ca-app-pub-3940256099942544~3347511713"
      }]
    ]
  }
}
```

### Test Ad Unit IDs
- Android Rewarded: `ca-app-pub-3940256099942544/5224354917`
- Android Test App: `ca-app-pub-3940256099942544~3347511713`

---

## Monitoring & Alerts

### Key Metrics to Monitor
1. **Ad Fill Rate** - Should be >80%
2. **Completion Rate** - Should be >85%
3. **Reward Rate** - Should be >95%
4. **Replay Attempts** - Should be <1% of claims
5. **Daily Active Ad Users** - Growth indicator
6. **Free-to-Paid Conversion** - Revenue indicator

### Logs to Check
```bash
# Server logs:
pm2 logs examiq-server | grep "ad-reward"

# Database queries:
sqlite3 server/data/saas.db "SELECT event_type, COUNT(*) FROM ad_telemetry GROUP BY event_type;"
```

---

## Future Enhancements

### Phase 5: Interstitial Ads (Not Recommended)
- Lower trust than rewarded
- Intrusive to video creation
- Easy to harm engagement

### Phase 6: Banner Ads (Low Priority)
- Place only in History tab
- Never cover creation controls
- Never show to paid users
- Use collapsible banners only

### Phase 7: App Open Ads (Post-Play Store)
- Requires stable distribution
- Policy-ready identity needed
- Implement after Play Store launch

### Phase 8: Mediation Network
- Google AdMob Mediation
- Multiple ad networks
- Higher fill rates
- Implement after production account approval

---

## Revenue Projections

### Conservative Estimates (Based on 1000 DAU)
- **Ad eCPM**: $2-5 (India market)
- **Fill Rate**: 85%
- **Completion Rate**: 90%
- **Daily Impressions**: 1000 × 2 ads × 0.85 × 0.90 = 1,530
- **Daily Ad Revenue**: 1,530 × $0.003 = $4.59
- **Monthly Ad Revenue**: ~$138

### Conversion Optimization
- **Free-to-Paid Rate**: Target 5-10%
- **Plan Mix**: 60% Starter, 30% Bronze, 10% Silver+
- **Monthly Subscription Revenue**: 1000 DAU × 7.5% × ₹150 avg = ₹11,250 (~$135)
- **Combined Monthly Revenue**: ~$273

---

## Support & Troubleshooting

### Common Issues

**Issue: "Ad not available" error**
- Check internet connection
- Verify test ad unit ID
- Check AdMob account status
- Ensure APK/dev build (not Expo Go)

**Issue: Nonce expired error**
- Session timeout is 10 minutes
- User must complete ad within window
- Retry with new session

**Issue: Replay attempt detected**
- Nonce already claimed
- User trying to claim same ad twice
- Logged as fraud attempt
- No credit granted

**Issue: Daily limit reached**
- User already claimed 2 ads today (IST)
- Limit resets at IST midnight
- Show upgrade CTA

### Debug Commands
```bash
# Check user's ad history:
sqlite3 server/data/saas.db \
  "SELECT * FROM ad_telemetry WHERE user_id='<USER_ID>' ORDER BY created_at DESC LIMIT 10;"

# Check today's ad metrics:
sqlite3 server/data/saas.db \
  "SELECT event_type, COUNT(*) FROM ad_telemetry WHERE created_at > strftime('%s', 'now', '-1 day') GROUP BY event_type;"

# Check for replay attempts:
sqlite3 server/data/saas.db \
  "SELECT * FROM ad_telemetry WHERE event_type='replay_attempt' ORDER BY created_at DESC;"
```

---

## Files Summary

### Backend
- `server/saas-db.js` - Database schema + telemetry functions
- `server/routes/billing.js` - Ad reward endpoints + metrics

### Mobile
- `examiq-studio-mobile/hooks/useAdReward.ts` - Ad lifecycle hook
- `examiq-studio-mobile/components/AdRewardModal.tsx` - Ad modal UI
- `examiq-studio-mobile/app/(tabs)/dashboard.tsx` - Integration point (existing)

### Configuration
- `examiq-studio-mobile/app.json` - AdMob app ID (already set)
- `examiq-studio-mobile/package.json` - Dependencies (already installed)

---

## Next Steps

1. **Verify Backend**
   - Run `npm test` on server
   - Check TypeScript compilation
   - Verify PM2 restart

2. **Build APK**
   - Run `eas build --platform android --profile preview`
   - Test on physical device
   - Verify ad loads and claims work

3. **Monitor Metrics**
   - Check `/api/billing/admin/ad-metrics` daily
   - Track fill rate, completion rate, replay attempts
   - Monitor free-to-paid conversion

4. **Iterate**
   - Adjust ad frequency based on user feedback
   - Optimize upgrade CTA copy
   - A/B test plan pricing

---

**Implementation Date**: 2024
**Status**: Ready for deployment
**Estimated Time to Deploy**: 2-3 hours
**Rollback Plan**: Disable ad endpoints, revert billing.js, restart server
