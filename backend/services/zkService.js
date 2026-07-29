const ZKLib = require('zklib');
const { query } = require('../db');

// اختبار اتصال (لا يستخدم قاعدة البيانات)
async function testConnection(ip, port = 4370, timeout = 10000) {
    const zk = new ZKLib(ip, port, timeout);
    try {
        await zk.createSocket();
        const info = await zk.getInfo();
        await zk.disconnect();
        return { success: true, deviceInfo: info };
    } catch (err) {
        return { success: false, error: err.message };
    }
}

// سحب كل البصمات (من تاريخ معين)
async function getAttendanceLogs(ip, port = 4370, fromDate = null, timeout = 15000) {
    const zk = new ZKLib(ip, port, timeout);
    try {
        await zk.createSocket();
        const logs = await zk.getAttendances();
        await zk.disconnect();

        // logs.data فيها { deviceUserId, recordTime, type }
        return logs.data.map(log => ({
            fingerprint_id: log.deviceUserId,   // uid
            punch_time: log.recordTime,
            punch_type: log.type,              // 0/1
            device_id: log.deviceId
        }));
    } catch (err) {
        throw err;
    }
}

// مزامنة كل الأجهزة النشطة وحفظ الحضور
async function syncAllDevices() {
    // جلب الأجهزة النشطة
    const devicesResult = await query('SELECT * FROM devices WHERE active = 1');
    const devices = devicesResult.rows;
    let totalSynced = 0;

    for (const device of devices) {
        try {
            const logs = await getAttendanceLogs(device.ip_address, device.port);
            for (const log of logs) {
                // البحث عن الموظف عن طريق fingerprint_id
                const employeeResult = await query(
                    'SELECT id FROM employees WHERE fingerprint_id = $1 AND active = 1',
                    [log.fingerprint_id]
                );
                const employee = employeeResult.rows[0];
                if (!employee) continue;

                // تجنب التكرار
                const existsResult = await query(
                    `SELECT id FROM attendance 
                     WHERE employee_id = $1 AND punch_time = $2 AND punch_type = $3`,
                    [employee.id, log.punch_time, log.punch_type]
                );
                if (existsResult.rows.length > 0) continue;

                // إدراج سجل الحضور
                await query(
                    `INSERT INTO attendance (employee_id, punch_time, punch_type, device_id, sync_status)
                     VALUES ($1, $2, $3, $4, 'auto')`,
                    [employee.id, log.punch_time, log.punch_type, device.id]
                );
                totalSynced++;
            }
        } catch (err) {
            console.error(`Device ${device.name} sync error:`, err.message);
        }
    }
    return totalSynced;
}

module.exports = { testConnection, syncAllDevices };