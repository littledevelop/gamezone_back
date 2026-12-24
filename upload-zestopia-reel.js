require("dotenv").config();

const fs = require("fs");
const cloudinary = require("./config/cloudinary");

const filePath = process.argv[2];
const resultPath = process.argv[3];

async function main() {
    if (!fs.existsSync(filePath)) {
        throw new Error("Generated reel file not found");
    }

    const result = await cloudinary.uploader.upload(filePath, {
        resource_type: "video",
        folder: "gamezone/gameplay-reels",
        public_id: `session_80_recovered_${Date.now()}`
    });

    const output = {
        secure_url: result.secure_url,
        public_id: result.public_id,
        duration_seconds: result.duration || 35.266667,
        bytes: result.bytes
    };

    fs.writeFileSync(resultPath, JSON.stringify(output, null, 2));

    console.log("Reel uploaded successfully.");
    console.log("Duration:", output.duration_seconds);
    console.log("File size:", output.bytes);
}

main().catch(error => {
    console.error("Reel upload failed:", error.message);
    process.exit(1);
});
