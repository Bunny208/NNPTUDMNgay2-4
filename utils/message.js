const express = require("express");
const multer = require("multer");
const path = require("path");
const Message = require("../schemas/messages");
const User = require("../schemas/users");
const { checkLogin } = require("./authHandler");

const router = express.Router();

// ===== MULTER SETUP =====
const fileStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, "uploads/"),
    filename: (req, file, cb) => {
        const timestamp = Date.now();
        const random = Math.round(Math.random() * 2E9);
        const ext = path.extname(file.originalname);
        cb(null, `${timestamp}-${random}${ext}`);
    }
});

const upload = multer({
    storage: fileStorage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

// ===== UTILITIES =====
const getUserById = async (userId) => {
    try {
        return await User.findOne({ _id: userId, isDeleted: false });
    } catch {
        return null;
    }
};

// ===== ROUTES =====

/**
 * GET /:userID
 * Lấy toàn bộ message giữa user hiện tại và userID
 */
router.get("/:userID", checkLogin, async (req, res) => {
    try {
        const { userID } = req.params;
        const currentUser = req.user._id;

        const recipient = await getUserById(userID);
        if (!recipient) {
            return res.status(404).json({ error: "Người dùng không tồn tại" });
        }

        const messages = await Message.find({
            isDeleted: false,
            $or: [
                { from: currentUser, to: userID },
                { from: userID, to: currentUser }
            ]
        })
            .sort({ createdAt: 1 })
            .populate("from to", "username email fullName avatarUrl");

        res.json(messages);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

/**
 * POST /
 * Gửi message (text hoặc file)
 * Body: { to, text, [file] }
 */
router.post("/", checkLogin, upload.single("file"), async (req, res) => {
    try {
        const { to, text } = req.body;
        const sender = req.user._id;

        const receiver = await getUserById(to);
        if (!receiver) {
            return res.status(404).json({ error: "Người nhận không tồn tại" });
        }

        if (String(receiver._id) === String(sender)) {
            return res.status(400).json({ error: "Không thể gửi tin nhắn cho chính mình" });
        }

        const hasFile = !!req.file;
        const messageType = hasFile ? "file" : "text";
        const messageContent = hasFile ? req.file.path : (text && text.trim());

        if (!messageContent) {
            return res.status(400).json({ error: "Nội dung không được để trống" });
        }

        const message = new Message({
            from: sender,
            to: receiver._id,
            type: messageType,
            text: messageContent
        });

        await message.save();
        await message.populate("from to", "username email fullName avatarUrl");

        res.status(201).json(message);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

/**
 * GET /
 * Lấy message cuối cùng của mỗi cuộc hội thoại
 */
router.get("/", checkLogin, async (req, res) => {
    try {
        const currentUser = req.user._id;

        const allMessages = await Message.find({
            isDeleted: false,
            $or: [
                { from: currentUser },
                { to: currentUser }
            ]
        })
            .sort({ createdAt: -1 })
            .populate("from to", "username email fullName avatarUrl");

        const conversationMap = new Map();
        const latestMessages = [];

        for (const msg of allMessages) {
            const partnerId = String(msg.from._id) === String(currentUser)
                ? String(msg.to._id)
                : String(msg.from._id);

            if (!conversationMap.has(partnerId)) {
                conversationMap.set(partnerId, true);
                latestMessages.push(msg);
            }
        }

        res.json(latestMessages);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

module.exports = router;
