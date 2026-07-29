const cron = require('node-cron');
const { syncAllDevices } = require('../services/zkService');
const { generateAlerts } = require('../services/alertGenerator');

// كل 30 دقيقة
cron.schedule('*/30 * * * *', async () => {
    try {
        console.log('[CRON] Auto syncing attendance...');
        const count = await syncAllDevices();
        console.log(`[CRON] Synced ${count} records`);
        
        // توليد التنبيهات بعد المزامنة
        await generateAlerts();
        console.log('[CRON] Alerts generated successfully');
    } catch (err) {
        console.error('[CRON] Error in attendance sync:', err);
    }
});

// تسجيل بدء الجدولة
console.log('[CRON] Attendance sync scheduler started (every 30 minutes)');