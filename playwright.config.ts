import {defineConfig} from "@playwright/test";

export default defineConfig({
    testDir: "./tests",
    workers: 2,
    timeout: 60000,
    use: {baseURL: "http://127.0.0.1:43638", viewport: {width: 390, height: 844}},
    projects: ["chromium", "firefox", "webkit"].map((name) => ({name, use: {browserName: name as "chromium" | "firefox" | "webkit"}})),
    webServer: {command: "npm run start:build", url: "http://127.0.0.1:43638", reuseExistingServer: !process.env.CI}
});
