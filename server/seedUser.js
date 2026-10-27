const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
require("dotenv").config({
    path: require("path").join(__dirname, ".env")
});

const User = require("./models/User");

const createAdmin = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        const hashedPassword = await bcrypt.hash("Admin@123", 10);

        const admin = new User({
            username: "admin",
            password: hashedPassword,
            role: "admin"
        });

        await admin.save();

        console.log("Admin user created successfully");
        console.log("Username: admin");
        console.log("Password: Admin@123");

        await mongoose.connection.close();
    } catch (error) {
        console.error("Error creating admin:", error.message);
    }
};

createAdmin();