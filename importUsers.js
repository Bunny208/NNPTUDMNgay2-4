const ExcelJS = require('exceljs');
const mongoose = require('mongoose');
const User = require('./schemas/users');
const crypto = require('crypto');

/**
 * Generate random password 16 characters
 */
const generatePassword = () => {
    return crypto.randomBytes(8).toString('hex').substring(0, 16);
};

/**
 * Import users from user.xlsx
 */
async function importUsersFromExcel() {
    try {
        // Connect to MongoDB
        await mongoose.connect('mongodb://localhost:27017/test');
        console.log('✓ Connected to MongoDB');

        // Read Excel file
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile('./user.xlsx');
        const worksheet = workbook.getWorksheet(1);

        console.log(`✓ Reading Excel file...`);

        // Get Role ID (assuming role "user" with specific ID)
        // You need to adjust this based on your roles collection
        const userRole = await mongoose.connection.collection('roles').findOne({ name: 'user' });
        if (!userRole) {
            console.error('✗ "user" role not found in database. Please create it first.');
            process.exit(1);
        }

        const roleId = userRole._id;
        console.log(`✓ Found user role ID: ${roleId}`);

        let importedCount = 0;
        let skippedCount = 0;
        const results = [];
        const promises = [];

        // Process Excel rows
        worksheet.eachRow((row, rowNumber) => {
            // Skip header row
            if (rowNumber === 1) return;

            let username = row.getCell(1).value;
            let emailCell = row.getCell(2).value;

            // Handle formula cells - extract result value
            if (typeof emailCell === 'object' && emailCell.result) {
                emailCell = emailCell.result;
            }

            if (!username || !emailCell) {
                skippedCount++;
                return;
            }

            // Create promise for async operation
            const promise = (async () => {
                try {
                    // Check if user exists
                    const existingUser = await User.findOne({ 
                        $or: [{ username }, { email: emailCell }] 
                    });

                    if (existingUser) {
                        results.push({
                            username,
                            email: emailCell,
                            status: 'SKIPPED',
                            reason: 'User already exists'
                        });
                        skippedCount++;
                        return;
                    }

                    // Generate random password
                    const password = generatePassword();

                    // Create user
                    const newUser = new User({
                        username,
                        email: emailCell,
                        password,
                        role: roleId,
                        isDeleted: false
                    });

                    await newUser.save();

                    results.push({
                        username,
                        email: emailCell,
                        password,
                        status: 'SUCCESS'
                    });

                    importedCount++;
                } catch (err) {
                    results.push({
                        username,
                        email: emailCell,
                        status: 'ERROR',
                        reason: err.message
                    });
                }
            })();

            promises.push(promise);
        });

        // Wait for all promises
        await Promise.all(promises);

        console.log('\n=== IMPORT RESULTS ===');
        console.log(`Total rows processed: ${worksheet.rowCount - 1}`);
        console.log(`✓ Imported: ${importedCount}`);
        console.log(`⊘ Skipped: ${skippedCount}`);
        console.log('\nDetails:');
        console.table(results);

        mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('✗ Error:', error.message);
        mongoose.connection.close();
        process.exit(1);
    }
}

importUsersFromExcel();
