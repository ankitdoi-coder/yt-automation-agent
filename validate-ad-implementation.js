#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

console.log('🔍 Smart Study Plus 2 - Ad Monetization Implementation Validator\n');

const checks = [];

// Check 1: Backend files exist
console.log('1️⃣  Checking backend files...');
const backendFiles = [
  'server/saas-db.js',
  'server/routes/billing.js',
];
backendFiles.forEach(file => {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    console.log(`   ✅ ${file}`);
    checks.push(true);
  } else {
    console.log(`   ❌ ${file} - NOT FOUND`);
    checks.push(false);
  }
});

// Check 2: Mobile files exist
console.log('\n2️⃣  Checking mobile files...');
const mobileFiles = [
  'examiq-studio-mobile/hooks/useAdReward.ts',
  'examiq-studio-mobile/components/AdRewardModal.tsx',
];
mobileFiles.forEach(file => {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    console.log(`   ✅ ${file}`);
    checks.push(true);
  } else {
    console.log(`   ❌ ${file} - NOT FOUND`);
    checks.push(false);
  }
});

// Check 3: Verify saas-db exports
console.log('\n3️⃣  Checking saas-db exports...');
try {
  const saasDb = require('./server/saas-db.js');
  const requiredExports = [
    'logAdTelemetry',
    'getAdMetrics',
    'createAdRewardNonce',
    'claimAdRewardCredit',
  ];
  requiredExports.forEach(exp => {
    if (typeof saasDb[exp] === 'function') {
      console.log(`   ✅ ${exp}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${exp} - NOT EXPORTED`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to load saas-db: ${err.message}`);
  checks.push(false);
}

// Check 4: Verify billing.js endpoints
console.log('\n4️⃣  Checking billing.js endpoints...');
try {
  const billingContent = fs.readFileSync(path.join(__dirname, 'server/routes/billing.js'), 'utf8');
  const endpoints = [
    "router.post('/ad-reward/session'",
    "router.post('/ad-reward/claim'",
    "router.get('/admin/ad-metrics'",
  ];
  endpoints.forEach(endpoint => {
    if (billingContent.includes(endpoint)) {
      console.log(`   ✅ ${endpoint}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${endpoint} - NOT FOUND`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to check billing.js: ${err.message}`);
  checks.push(false);
}

// Check 5: Verify ad_telemetry table creation
console.log('\n5️⃣  Checking ad_telemetry table schema...');
try {
  const saasDbContent = fs.readFileSync(path.join(__dirname, 'server/saas-db.js'), 'utf8');
  const schemaChecks = [
    'CREATE TABLE IF NOT EXISTS ad_telemetry',
    'user_id TEXT NOT NULL',
    'event_type TEXT NOT NULL',
    'nonce TEXT',
    'reward_amount INTEGER',
    'error_code TEXT',
    'idx_ad_telemetry_user',
    'idx_ad_telemetry_event',
  ];
  schemaChecks.forEach(check => {
    if (saasDbContent.includes(check)) {
      console.log(`   ✅ ${check}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${check} - NOT FOUND`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to check schema: ${err.message}`);
  checks.push(false);
}

// Check 6: Verify fraud prevention logic
console.log('\n6️⃣  Checking fraud prevention logic...');
try {
  const billingContent = fs.readFileSync(path.join(__dirname, 'server/routes/billing.js'), 'utf8');
  const fraudChecks = [
    'claimAdRewardCredit',
    'replay_attempt',
    'REPLAY_DETECTED',
    'AD_LIMIT_REACHED',
    'logAdTelemetry',
  ];
  fraudChecks.forEach(check => {
    if (billingContent.includes(check)) {
      console.log(`   ✅ ${check}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${check} - NOT FOUND`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to check fraud prevention: ${err.message}`);
  checks.push(false);
}

// Check 7: Verify mobile hook implementation
console.log('\n7️⃣  Checking mobile hook implementation...');
try {
  const hookContent = fs.readFileSync(path.join(__dirname, 'examiq-studio-mobile/hooks/useAdReward.ts'), 'utf8');
  const hookChecks = [
    'export function useAdReward',
    'startSession',
    'loadAd',
    'showAd',
    'AD_COOLDOWN_MS',
    'AD_FAILURE_COOLDOWN_MS',
  ];
  hookChecks.forEach(check => {
    if (hookContent.includes(check)) {
      console.log(`   ✅ ${check}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${check} - NOT FOUND`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to check hook: ${err.message}`);
  checks.push(false);
}

// Check 8: Verify modal component
console.log('\n8️⃣  Checking modal component...');
try {
  const modalContent = fs.readFileSync(path.join(__dirname, 'examiq-studio-mobile/components/AdRewardModal.tsx'), 'utf8');
  const modalChecks = [
    'export function AdRewardModal',
    'stage === \'unsupported\'',
    'stage === \'loading\'',
    'stage === \'ready\'',
    'stage === \'success\'',
    'stage === \'error\'',
    'handleWatchAd',
  ];
  modalChecks.forEach(check => {
    if (modalContent.includes(check)) {
      console.log(`   ✅ ${check}`);
      checks.push(true);
    } else {
      console.log(`   ❌ ${check} - NOT FOUND`);
      checks.push(false);
    }
  });
} catch (err) {
  console.log(`   ❌ Failed to check modal: ${err.message}`);
  checks.push(false);
}

// Summary
console.log('\n' + '='.repeat(60));
const passed = checks.filter(c => c).length;
const total = checks.length;
const percentage = Math.round((passed / total) * 100);

console.log(`\n📊 Validation Results: ${passed}/${total} checks passed (${percentage}%)\n`);

if (percentage === 100) {
  console.log('✅ All checks passed! Implementation is ready for deployment.\n');
  console.log('📋 Next steps:');
  console.log('   1. Run: npm test (in server directory)');
  console.log('   2. Run: npm run typecheck (in mobile directory)');
  console.log('   3. Restart PM2: pm2 restart examiq-server');
  console.log('   4. Build APK: eas build --platform android --profile preview');
  console.log('   5. Test on device with free user account\n');
  process.exit(0);
} else if (percentage >= 80) {
  console.log('⚠️  Most checks passed, but some issues found. Review above.\n');
  process.exit(1);
} else {
  console.log('❌ Critical issues found. Please review the implementation.\n');
  process.exit(1);
}
