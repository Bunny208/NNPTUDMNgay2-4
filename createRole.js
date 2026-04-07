const mongoose = require('mongoose');
const Role = require('./schemas/roles');

async function createUserRole() {
    try {
        await mongoose.connect('mongodb://localhost:27017/test');
        console.log('✓ Connected to MongoDB');

        // Check if user role exists
        let userRole = await Role.findOne({ name: 'user' });
        
        if (userRole) {
            console.log(`✓ Role "user" already exists with ID: ${userRole._id}`);
        } else {
            // Create user role
            userRole = new Role({
                name: 'user',
                description: 'Regular user role',
                permissions: []
            });
            
            await userRole.save();
            console.log(`✓ Created role "user" with ID: ${userRole._id}`);
        }

        mongoose.connection.close();
    } catch (error) {
        console.error('✗ Error:', error.message);
        mongoose.connection.close();
        process.exit(1);
    }
}

createUserRole();
