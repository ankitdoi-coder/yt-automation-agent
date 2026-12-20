# Ad Monetization System - Quick Reference Guide

## For Backend Developers

### Adding Ad Telemetry to Custom Endpoints

```javascript
const { logAdTelemetry } = require('../saas-db');

// Log an ad event
await logAdTelemetry(
  userId,           // string
  'rewarded-test',  // adUnit
  'ad_completed',   // eventType: session_issued, ad_loaded, ad_shown, ad_completed, reward_claimed, replay_attempt
  'success',        // status: success, failed, blocked
  nonce,            // string or null
  1,                // rewardAmount (credits)
  null,             // errorCode or null
  '1.0.0',          // appVersion
  'preview',        // buildType: preview, production, development
  'android'         // platform
);
```

### Checking Ad Metrics

```javascript
const { getAdMetrics } = require('../saas-db');

const metrics = await getAdMetrics();
console.log(metrics.allTime.fillRate);        // "93.2"
console.log(metrics.today.rewardsClaimed);    // 45
console.log(metrics.month.creditsGranted);    // 1250
```

### Preventing Direct Credit Grants

```javascript
// ❌ WRONG - Never do this:
await run(`UPDATE users SET credits = credits + 1 WHERE id = ?`, [userId]);

// ✅ RIGHT - Always use nonce-based flow:
const nonce = await createAdRewardNonce(userId, 'rewarded-test');
// ... user watches ad ...
await claimAdRewardCredit(userId, nonce);
```

---

## For Mobile Developers

### Using the Ad Reward Hook

```typescript
import { useAdReward } from '@/hooks/useAdReward';

function MyComponent() {
  const ad = useAdReward();

  const handleWatchAd = async () => {
    try {
      // 1. Start session (get nonce)
      const nonce = await ad.startSession();
      
      // 2. Load ad
      await ad.loadAd(nonce);
      
      // 3. Show ad and handle reward
      await ad.showAd(nonce, async () => {
        // This callback fires when user completes ad
        const result = await serverClient.claimAdRewardNonce(nonce);
        console.log('Credit granted!', result.entitlement);
      });
    } catch (err) {
      console.error('Ad failed:', err.message);
    }
  };

  return (
    <TouchableOpacity onPress={handleWatchAd} disabled={ad.isClaiming}>
      <Text>{ad.isClaiming ? 'Processing...' : 'Watch Ad'}</Text>
    </TouchableOpacity>
  );
}
```

### Using the Ad Modal Component

```typescript
import { AdRewardModal } from '@/components/AdRewardModal';
import { useState } from 'react';

function Dashboard() {
  const [adModalVisible, setAdModalVisible] = useState(false);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);

  return (
    <>
      <TouchableOpacity onPress={() => setAdModalVisible(true)}>
        <Text>+1 Ad</Text>
      </TouchableOpacity>

      <AdRewardModal
        visible={adModalVisible}
        entitlement={entitlement}
        onClose={() => setAdModalVisible(false)}
        onSuccess={(updatedEnt) => {
          setEntitlement(updatedEnt);
          Alert.alert('Success!', 'You earned +1 credit!');
        }}
      />
    </>
  );
}
```

### Checking Ad Availability

```typescript
// Check if user can watch ads
if (entitlement?.plan === 'free' || entitlement?.plan === 'starter') {
  if (entitlement.adRewardsLeftToday > 0) {
    // Show ad button
  } else {
    // Show "Daily limit reached" message
  }
}

// Never show ads to paid users
if (entitlement?.plan !== 'free' && entitlement?.plan !== 'starter') {
  // Hide ad button
}

// Never show ads to admin
if (entitlement?.plan === 'admin') {
  // Hide ad button
}
```

---

## API Reference

### POST /api/billing/ad-reward/session

**Request**
```json
{
  "adUnit": "rewarded-test",
  "appVersion": "1.0.0",
  "buildType": "preview",
  "platform": "android"
}
```

**Response (Success)**
```json
{
  "ok": true,
  "nonce": "ad_a1b2c3d4e5f6...",
  "expiresInSec": 600
}
```

**Response (Error)**
```json
{
  "error": "User account required",
  "code": "UNAUTHORIZED"
}
```

---

### POST /api/billing/ad-reward/claim

**Request**
```json
{
  "nonce": "ad_a1b2c3d4e5f6...",
  "adUnit": "rewarded-test",
  "appVersion": "1.0.0",
  "buildType": "preview",
  "platform": "android"
}
```

**Response (Success)**
```json
{
  "ok": true,
  "entitlement": {
    "plan": "free",
    "planName": "Free Plan",
    "credits": 3,
    "adRewardsLeftToday": 1,
    ...
  }
}
```

**Response (Replay Attempt)**
```json
{
  "error": "Reward already claimed",
  "code": "REPLAY_DETECTED"
}
```

**Response (Daily Limit)**
```json
{
  "error": "Daily ad reward limit reached (2/day). Come back tomorrow or upgrade!",
  "code": "AD_LIMIT_REACHED"
}
```

---

### GET /api/billing/admin/ad-metrics

**Response**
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

---

## Database Queries

### Check User's Ad History

```sql
SELECT * FROM ad_telemetry 
WHERE user_id = 'usr_12345' 
ORDER BY created_at DESC 
LIMIT 20;
```

### Check Today's Ad Metrics

```sql
SELECT event_type, COUNT(*) as count 
FROM ad_telemetry 
WHERE created_at > strftime('%s', 'now', '-1 day')
GROUP BY event_type;
```

### Find Replay Attempts

```sql
SELECT user_id, nonce, created_at 
FROM ad_telemetry 
WHERE event_type = 'replay_attempt' 
ORDER BY created_at DESC;
```

### Check Daily Ad Limit for User

```sql
SELECT ad_rewards_count 
FROM daily_usage 
WHERE user_id = 'usr_12345' 
AND usage_date = date('now', '+5 hours 30 minutes');  -- IST
```

### Calculate Ad Revenue (Proxy)

```sql
SELECT 
  COUNT(*) as total_credits_granted,
  COUNT(*) * 0.003 as estimated_revenue_usd
FROM ad_telemetry 
WHERE event_type = 'reward_claimed' 
AND status = 'success';
```

---

## Common Errors & Solutions

### "Reward session is missing"
- **Cause**: Nonce not provided or empty
- **Fix**: Call `startAdRewardSession()` first to get nonce

### "Invalid reward session"
- **Cause**: Nonce doesn't exist or belongs to different user
- **Fix**: Verify nonce is from current session and user

### "Reward already claimed"
- **Cause**: Nonce was already used (replay attempt)
- **Fix**: Start a new session with new nonce

### "Reward session expired"
- **Cause**: More than 10 minutes passed since nonce issued
- **Fix**: Start a new session

### "Daily ad reward limit reached"
- **Cause**: User already claimed 2 ads today (IST)
- **Fix**: Show upgrade CTA, limit resets at IST midnight

### "Ad not available" (Mobile)
- **Cause**: Running in Expo Go or web
- **Fix**: Build APK or dev build, test on physical device

### "Ad failed to load"
- **Cause**: Network issue, AdMob account issue, or test ad not configured
- **Fix**: Check internet, verify AdMob app ID, check test ad unit

---

## Testing Checklist

### Before Deployment
- [ ] Backend: `npm test` passes
- [ ] Mobile: `npm run typecheck` passes
- [ ] Database: `ad_telemetry` table created
- [ ] Endpoints: All 3 ad endpoints respond
- [ ] Validation: `node validate-ad-implementation.js` passes

### After Deployment
- [ ] Free user can start ad session
- [ ] Free user can load test ad
- [ ] Free user can watch and complete ad
- [ ] Credit added to user account
- [ ] Entitlement refreshed on dashboard
- [ ] Second ad shows cooldown
- [ ] Third ad shows daily limit error
- [ ] Paid user doesn't see ad button
- [ ] Admin doesn't see ad button
- [ ] Replay attempt is blocked
- [ ] Metrics endpoint returns data

---

## Performance Tips

### Optimize Ad Loading
```typescript
// Preload ad in background
useEffect(() => {
  if (entitlement?.adRewardsLeftToday > 0) {
    // Start session early
    ad.startSession().catch(() => {});
  }
}, [entitlement]);
```

### Batch Telemetry Queries
```javascript
// Instead of querying per user:
const allMetrics = await getAdMetrics();  // Single query

// Don't do this:
for (const user of users) {
  const userMetrics = await all(
    'SELECT * FROM ad_telemetry WHERE user_id = ?',
    [user.id]
  );
}
```

### Cache Entitlement
```typescript
// Refresh only when needed
const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);

useEffect(() => {
  serverClient.getMe().then(user => {
    setEntitlement(user.entitlement);
  });
}, []);  // Only on mount

// After ad claim:
const result = await serverClient.claimAdRewardNonce(nonce);
setEntitlement(result.entitlement);  // Update from response
```

---

## Monitoring Dashboard

### Key Metrics to Track
1. **Fill Rate** - Ads shown / Ads loaded (target: >85%)
2. **Completion Rate** - Ads completed / Ads shown (target: >80%)
3. **Reward Rate** - Rewards claimed / Ads completed (target: >95%)
4. **Replay Attempts** - Should be <1% of claims
5. **Daily Active Ad Users** - Growth indicator
6. **Free-to-Paid Conversion** - Revenue indicator

### Alert Thresholds
- Fill rate drops below 70% → Check AdMob account
- Completion rate drops below 60% → Check ad quality
- Replay attempts exceed 5% → Investigate fraud
- Daily limit errors exceed 30% → Consider increasing limit

---

## Support Contacts

- **Admin Email**: ankitdoi82@gmail.com
- **Admin WhatsApp**: +91 8239512145
- **Server**: https://smartstudyplus2.duckdns.org
- **UPI ID**: ankitdoi82@oksbi

---

**Last Updated**: 2024
**Version**: 1.0.0
**Status**: Production Ready
