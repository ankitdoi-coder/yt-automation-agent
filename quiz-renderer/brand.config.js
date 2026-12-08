// All brand-related settings live here.
module.exports = {
  channelName: 'Exam IQ Bharat',
  logoPath: require('path').resolve(__dirname, '../assets/channel_logo.png'), // optional; falls back to a letter badge
  showSubscribedPill: true,      // set false for Shorts if you don't want it
  subscribedText: 'Subscribed',
  progressMode: 'static',        // 'timer' | 'static' | 'off'
  timerSeconds: 10,
  showExplanation: false,        // answer slide explanation glass card
};
