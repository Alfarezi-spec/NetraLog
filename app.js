import { FaceDetector, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/vision_bundle.mjs";
import { 
    initializeStorage, 
    getEmployees, 
    getSettings, 
    formatDateConsistent 
} from './utils.js';

// Load face-api.js untuk face recognition, gunakan script lokal jika sudah tersedia
let faceApiLoadPromise = Promise.resolve().then(() => {
    if (typeof faceapi !== 'undefined') {
        console.log("Face-api.js already loaded");
        return true;
    }

    return new Promise((resolve) => {
        const scriptFaceApi = document.createElement('script');
        scriptFaceApi.src = '/face-api/face-api.min.js';
        scriptFaceApi.async = true;
        scriptFaceApi.type = 'text/javascript';
        
        scriptFaceApi.onload = () => {
            console.log("Face-api.js script loaded successfully");
            resolve(true);
        };
        
        scriptFaceApi.onerror = (event) => {
            console.error("Failed to load face-api.js script", event);
            resolve(false);
        };
        
        document.head.appendChild(scriptFaceApi);
        
        // Fallback timeout jika script tidak load
        setTimeout(() => {
            console.warn("Face-api.js load timeout, but continuing anyway");
            resolve(false);
        }, 60000);
    });
});

// Inisialisasi storage
initializeStorage();

function loadAnnouncement() {
    const settings = getSettings();
    const announcement = settings?.announcement?.trim();
    if (announcement && announcementBanner && globalAnnouncementText) {
        announcementBanner.style.display = "flex";
        globalAnnouncementText.textContent = announcement;
    } else if (announcementBanner) {
        announcementBanner.style.display = "none";
    }
}

// SVG Icons for notifications
const svgIcons = {
    success: `<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>`,
    warning: `<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>`,
    danger: `<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>`
};

// Elements
const timeDisplay = document.getElementById("timeDisplay");
const dateDisplay = document.getElementById("dateDisplay");
const btnStartAttendance = document.getElementById("btnStartAttendance");
const webcam = document.getElementById("webcam");
const scanOverlay = document.getElementById("scanOverlay");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const canvasOverlay = document.getElementById("canvasOverlay");

const notificationBar = document.getElementById("notificationBar");
const notiIcon = document.getElementById("notiIcon");
const notiTitle = document.getElementById("notiTitle");
const notiDesc = document.getElementById("notiDesc");

const identityEmpty = document.getElementById("identityEmpty");
const identityContent = document.getElementById("identityContent");
const employeeImg = document.getElementById("employeeImg");
const employeeName = document.getElementById("employeeName");
const employeeRole = document.getElementById("employeeRole");
const employeeId = document.getElementById("employeeId");
const statusBadge = document.getElementById("statusBadge");
const noteCardBody = document.getElementById("noteCardBody");
const announcementBanner = document.getElementById("globalAnnouncementBanner");
const globalAnnouncementText = document.getElementById("announcementText");

const placeholderIconSvg = cameraPlaceholder.querySelector("svg");

const getStartButtonHtml = (label, iconType = "camera") => {
    const icons = {
        camera: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right: 5px; vertical-align: middle;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>`,
        gps: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right: 5px; vertical-align: middle;"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"></path></svg>`
    };
    return `${icons[iconType] || icons.camera}${label}`;
};

const updatePlaceholderIcon = (iconType) => {
    if (!placeholderIconSvg) return;
    const icons = {
        camera: `<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle>`,
        gps: `<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"></path>`
    };
    placeholderIconSvg.innerHTML = icons[iconType] || icons.camera;
};

loadAnnouncement();

// Admin Modal Elements
const btnAdminLogin = document.getElementById("btnAdminLogin");
const modalAdmin = document.getElementById("modalAdmin");
const btnCloseModal = document.getElementById("btnCloseModal");
const adminLoginForm = document.getElementById("adminLoginForm");
const modalAlert = document.getElementById("modalAlert");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");

let faceDetector = null;
let isModelLoaded = false;
let stream = null;
let simulatedHour = null; // Used to override testing hours
let simulatedMinute = null; // Used to override testing minutes
let lastVideoTime = -1;
let activeDetectionLoop = null;
let isProcessing = false;
let isLocationVerified = false;
let simulatedGps = "auto"; // "auto", "inside", "outside"

// Face Recognition variables
let faceApiReady = false;
let faceDescriptors = {}; // Store face descriptors: { employeeNik: descriptor array }

// Tracking state for face detection stability
let faceDetectedStartTime = null;
const DETECTION_STABILITY_MS = 1200; // Face must be detected for 1.2s to trigger check
let scanTimeoutTimer = null;
let notificationHideTimer = null;

// Initialize Live Clock with Indonesian Locale
function updateClock() {
    const now = new Date();
    
    // If simulatedHour/simulatedMinute is active, override for testing
    let hours = now.getHours();
    if (simulatedHour !== null) {
        hours = simulatedHour;
    }
    
    let minutes = now.getMinutes();
    if (simulatedMinute !== null) {
        minutes = simulatedMinute;
    }
    
    const minutesStr = String(minutes).padStart(2, '0');
    const secondsStr = String(now.getSeconds()).padStart(2, '0');
    
    timeDisplay.innerHTML = `${String(hours).padStart(2, '0')}:${minutesStr}<span class="seconds">:${secondsStr}</span>`;
    
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    dateDisplay.textContent = now.toLocaleDateString('id-ID', options);
}

setInterval(updateClock, 1000);
updateClock(); // Initial run

// Load MediaPipe Face Detector
async function loadFaceDetector() {
    try {
        btnStartAttendance.disabled = true;
        btnStartAttendance.innerHTML = `
            <svg viewBox="0 0 24 24" style="animation: rotate 2s linear infinite">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="40 10"></circle>
            </svg>
            Memuat Model AI...
        `;
        
        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm"
        );
        
        faceDetector = await FaceDetector.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
                delegate: "GPU"
            },
            runningMode: "VIDEO"
        });
        
        isModelLoaded = true;
        
        // Wait for face-api to load, then initialize face recognition
        await waitForFaceApiReady();
        
        resetUI();
    } catch (err) {
        console.error("Gagal memuat model Face Detector:", err);
        btnStartAttendance.textContent = "Gagal memuat AI. Muat ulang halaman!";
    }
}

// Wait for face-api.js to be ready with model loading
async function waitForFaceApiReady() {
    // First wait for script to load (via promise above)
    await faceApiLoadPromise;
    
    return new Promise(async resolve => {
        const checkInterval = setInterval(async () => {
            // Check if faceapi is loaded
            if (typeof faceapi !== 'undefined' && 
                faceapi.nets && 
                typeof faceapi.detectSingleFace === 'function') {
                
                try {
                    clearInterval(checkInterval);
                    
                    // Load required models from local assets
                    console.log("Loading face-api models from local files...");
                    const MODEL_URL = '/face-api/model/';
                    
                    await Promise.all([
                        faceapi.loadTinyFaceDetectorModel(MODEL_URL),
                        faceapi.loadFaceLandmarkModel(MODEL_URL),
                        faceapi.loadFaceRecognitionModel(MODEL_URL)
                    ]);
                    
                    console.log("Face-api.js models loaded successfully!");
                    faceApiReady = true;
                    loadFaceDescriptorsFromStorage();
                    resolve();
                    return;
                } catch (err) {
                    console.error("Error loading face-api models:", err);
                    // Resolve anyway to continue without face recognition
                    resolve();
                }
            }
        }, 100);
        
        // Timeout setelah 60 detik (untuk download models)
        setTimeout(() => {
            clearInterval(checkInterval);
            console.warn("Face API model loading timeout");
            resolve();
        }, 60000);
    });
}

// Load face descriptors from localStorage
function loadFaceDescriptorsFromStorage() {
    try {
        const stored = localStorage.getItem('absensi_face_descriptors');
        if (stored) {
            faceDescriptors = JSON.parse(stored);
            const descriptorCount = Object.values(faceDescriptors).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
            console.log(`Face descriptors loaded: ${Object.keys(faceDescriptors).length} employees, ${descriptorCount} descriptors total`);
        } else {
            faceDescriptors = {};
            console.warn("No registered face descriptors found in localStorage.");
        }
    } catch (err) {
        console.error("Error loading face descriptors:", err);
        faceDescriptors = {};
    }
}

// Extract face descriptor from canvas/image
async function extractFaceDescriptor(imageData) {
    if (!faceApiReady) return null;
    
    try {
        // Create temporary canvas
        const canvas = document.createElement('canvas');
        canvas.width = imageData.width;
        canvas.height = imageData.height;
        const ctx = canvas.getContext('2d');
        ctx.putImageData(imageData, 0, 0);
        
        // Detect faces and get descriptors
        const detections = await faceapi
            .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
            .withFaceLandmarks()
            .withFaceDescriptor();
        
        if (detections && detections.descriptor) {
            return Array.from(detections.descriptor);
        }
        return null;
    } catch (err) {
        console.error("Error extracting face descriptor:", err);
        return null;
    }
}

// Calculate distance between two descriptors (euclidean distance)
function calculateDescriptorDistance(desc1, desc2) {
    if (!desc1 || !desc2 || desc1.length !== desc2.length) return Infinity;
    
    let sum = 0;
    for (let i = 0; i < desc1.length; i++) {
        const diff = desc1[i] - desc2[i];
        sum += diff * diff;
    }
    return Math.sqrt(sum);
}

// Match face descriptor against all registered employees
function matchFaceDescriptor(descriptor, threshold = 0.6) {
    if (!descriptor || Object.keys(faceDescriptors).length === 0) {
        return null;
    }
    
    let bestMatch = { nik: null, distance: Infinity, employee: null };
    const employees = getEmployees();
    
    for (const nik in faceDescriptors) {
        const storedDescriptors = faceDescriptors[nik];
        
        // Compare against all stored descriptors for this employee
        for (const storedDesc of storedDescriptors) {
            const distance = calculateDescriptorDistance(descriptor, storedDesc);
            if (distance < bestMatch.distance) {
                bestMatch.distance = distance;
                bestMatch.nik = nik;
            }
        }
    }
    
    // Check if match is within threshold
    if (bestMatch.distance < threshold) {
        bestMatch.employee = employees.find(e => e.nik === bestMatch.nik);
        return bestMatch;
    }
    
    return null;
}

// Get face from video frame
async function getFaceFromVideoFrame(videoElement) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoElement, 0, 0);
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return imageData;
    } catch (err) {
        console.error("Error getting face from video:", err);
        return null;
    }
}

// Geolocation Distance Calculator (Haversine Formula)
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Earth radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // distance in meters
}

// Promisified Geolocation API
function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Geolocation tidak didukung oleh browser ini."));
        } else {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 8000,
                maximumAge: 0
            });
        }
    });
}

// Camera Control
async function startCameraFlow() {
    if (!isModelLoaded) return;
    const settings = getSettings();
    if (settings.disableAttendance) return;
    
    // Prevent double clicks or rapid triggers
    isProcessing = false;
    
    try {
        hideNotification();
        
        if (noteCardBody) {
            noteCardBody.textContent = "";
            noteCardBody.classList.remove("has-note");
        }
        
        // Stop any previous stream first and wait for the OS to release hardware
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            stream = null;
            await new Promise(resolve => setTimeout(resolve, 250));
        }
        
        btnStartAttendance.disabled = true;
        btnStartAttendance.style.opacity = "0.6";
        btnStartAttendance.textContent = "Menghubungkan Kamera...";
        
        stream = await navigator.mediaDevices.getUserMedia({
            video: { 
                width: { ideal: 1280 }, 
                height: { ideal: 720 },
                facingMode: "user" 
            },
            audio: false
        });
        
        webcam.srcObject = stream;
        webcam.style.display = "block";
        cameraPlaceholder.style.display = "none";
        scanOverlay.style.display = "block";
        canvasOverlay.style.display = "block";
        
        btnStartAttendance.textContent = "Menunggu Wajah...";
        
        isProcessing = false;
        
        // Reset face tracking timers
        faceDetectedStartTime = null;
        lastVideoTime = -1;
        
        // Wait for the video to actually start playing
        await webcam.play();
        
        // Set canvas dimensions to match video
        canvasOverlay.width = webcam.videoWidth;
        canvasOverlay.height = webcam.videoHeight;
        
        // Timeout if no face is detected within 8 seconds
        scanTimeoutTimer = setTimeout(() => {
            handleAttendanceFail();
        }, 8000);
        
        // Start detection loop
        activeDetectionLoop = requestAnimationFrame(detectionLoop);
    } catch (err) {
        console.error("Gagal mengakses kamera:", err);

        let pesanError = "Gagal mengakses kamera. Coba lagi.";

        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
            pesanError = "❌ Izin kamera ditolak.\n\nBuka pengaturan browser Anda dan izinkan akses kamera untuk localhost, lalu muat ulang halaman.";
        } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
            pesanError = "❌ Kamera tidak ditemukan.\n\nPastikan kamera sudah terhubung dan tidak dinonaktifkan di Device Manager.";
        } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
            pesanError = "❌ Kamera sedang digunakan aplikasi lain.\n\nTutup aplikasi lain yang menggunakan kamera (Zoom, Teams, OBS, dll), lalu coba lagi.";
        } else if (err.name === "AbortError") {
            pesanError = "⚠️ Kamera timeout — kemungkinan sedang dipakai aplikasi lain.\n\nTutup aplikasi lain yang mungkin menggunakan kamera, lalu klik OK untuk mencoba ulang.";
        } else if (err.name === "OverconstrainedError") {
            pesanError = "❌ Resolusi kamera tidak didukung.\n\nMencoba ulang dengan pengaturan standar...";
        }

        // For AbortError / NotReadableError, offer a retry with lower constraints
        if (err.name === "AbortError" || err.name === "NotReadableError") {
            // Make sure to clean up before retry
            stopCamera();
            
            const retry = confirm(pesanError);
            if (retry) {
                resetUI();
                // Wait for OS to fully release hardware
                await new Promise(resolve => setTimeout(resolve, 2000));
                try {
                    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                    webcam.srcObject = stream;
                    webcam.style.display = "block";
                    cameraPlaceholder.style.display = "none";
                    scanOverlay.style.display = "block";
                    canvasOverlay.style.display = "block";
                    btnStartAttendance.disabled = true;
                    btnStartAttendance.style.opacity = "0.6";
                    btnStartAttendance.textContent = "Menunggu Wajah...";
                    isProcessing = false;
                    faceDetectedStartTime = null;
                    lastVideoTime = -1;
                    await webcam.play();
                    canvasOverlay.width = webcam.videoWidth;
                    canvasOverlay.height = webcam.videoHeight;
                    scanTimeoutTimer = setTimeout(() => { handleAttendanceFail(); }, 8000);
                    activeDetectionLoop = requestAnimationFrame(detectionLoop);
                    return;
                } catch (retryErr) {
                    console.error("Retry gagal:", retryErr);
                    stopCamera();
                    alert("❌ Kamera masih tidak bisa diakses. Pastikan kamera tidak digunakan aplikasi lain dan coba lagi.");
                }
            }
        } else {
            stopCamera();
            alert(pesanError);
        }

        resetUI();
    }
}

function stopCamera() {
    // Cancel animation frame
    if (activeDetectionLoop) {
        cancelAnimationFrame(activeDetectionLoop);
        activeDetectionLoop = null;
    }
    
    // Clear timeout timer
    if (scanTimeoutTimer) {
        clearTimeout(scanTimeoutTimer);
        scanTimeoutTimer = null;
    }
    
    // Stop all media tracks properly
    if (stream) {
        stream.getTracks().forEach(track => {
            track.stop();
            track.enabled = false;
        });
        stream = null;
    }
    
    // Release webcam element
    if (webcam) {
        try {
            // Pause playback
            webcam.pause();
            
            // Remove source object
            if (webcam.srcObject) {
                webcam.srcObject = null;
            }
            
            // Clear src attribute if exists
            if (webcam.src) {
                webcam.src = '';
            }
            
            // Reset video properties
            try {
                webcam.load();
            } catch (e) {
                // Sometimes load() throws, ignore
            }
        } catch (e) {
            console.warn("Error releasing webcam:", e);
        }
    }
    
    // Wait a bit to ensure hardware release
    setTimeout(() => {
        webcam.style.display = "none";
        cameraPlaceholder.style.display = "flex";
        scanOverlay.style.display = "none";
        canvasOverlay.style.display = "none";
    }, 100);
}

function checkAttendanceStatus() {
    const settings = getSettings();
    const alertText = document.querySelector(".info-alert p");
    const identityEmptyEl = document.getElementById("identityEmpty");
    const infoAlertEl = document.querySelector(".info-alert");

    if (settings.disableAttendance) {
        btnStartAttendance.disabled = true;
        btnStartAttendance.style.opacity = "0.5";
        btnStartAttendance.style.cursor = "not-allowed";
        btnStartAttendance.innerHTML = `
            <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
            </svg>
            Absensi Nonaktif
        `;
        
        const phTitle = cameraPlaceholder.querySelector("h3");
        const phDesc = cameraPlaceholder.querySelector("p");
        if (phTitle) phTitle.textContent = "Sistem Absensi Nonaktif";
        if (phDesc) phDesc.textContent = "Sistem absensi sedang dinonaktifkan oleh Administrator. Silakan hubungi admin untuk informasi lebih lanjut.";
        
        if (alertText) {
            alertText.innerHTML = `<strong>Sistem Absensi Nonaktif:</strong> Tidak menerima pencatatan presensi saat ini.`;
        }
        if (infoAlertEl) {
            infoAlertEl.style.borderColor = "var(--color-danger)";
            infoAlertEl.style.background = "var(--color-danger-glow)";
            const alertSvg = infoAlertEl.querySelector("svg");
            if (alertSvg) {
                alertSvg.innerHTML = `<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>`;
                alertSvg.style.stroke = "var(--color-danger)";
            }
        }

        if (identityEmptyEl) {
            identityEmptyEl.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-danger)" stroke-width="1.5">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
                </svg>
                <p style="color: var(--text-muted);">Sistem absensi dinonaktifkan.</p>
            `;
        }
        
        return true;
    } else {
        if (infoAlertEl) {
            infoAlertEl.style.borderColor = "";
            infoAlertEl.style.background = "";
            const alertSvg = infoAlertEl.querySelector("svg");
            if (alertSvg) {
                alertSvg.innerHTML = `<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="12" x2="12" y2="16"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>`;
                alertSvg.style.stroke = "";
            }
        }
        if (identityEmptyEl) {
            identityEmptyEl.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
                <p>Menunggu pemindaian wajah...</p>
            `;
        }
    }
    return false;
}

function resetUI() {
    isProcessing = false;
    isLocationVerified = false;
    
    if (checkAttendanceStatus()) return;

    btnStartAttendance.disabled = false;
    btnStartAttendance.style.opacity = "1";
    btnStartAttendance.style.cursor = "pointer";
    
    const settings = getSettings();
    const phTitle = cameraPlaceholder.querySelector("h3");
    const phDesc = cameraPlaceholder.querySelector("p");

    if (settings.enableLocationLock) {
        // Step 1: GPS verification mode
        if (phTitle) phTitle.textContent = "Verifikasi Lokasi Dahulu";
        if (phDesc) phDesc.textContent = "Klik tombol di bawah untuk memeriksa apakah Anda berada dalam area kantor sebelum kamera diaktifkan.";

        btnStartAttendance.innerHTML = getStartButtonHtml("Verifikasi Lokasi", "gps");
        updatePlaceholderIcon("gps");
    } else {
        // Normal mode: open camera directly
        if (phTitle) phTitle.textContent = "Kamera Belum Aktif";
        if (phDesc) phDesc.textContent = "Klik tombol di bawah ini untuk mengaktifkan kamera dan mulai melakukan pemindaian wajah untuk presensi harian Anda.";

        btnStartAttendance.innerHTML = getStartButtonHtml("Mulai Absen", "camera");
        updatePlaceholderIcon("camera");
    }
    
    if (noteCardBody) {
        noteCardBody.textContent = "";
        noteCardBody.classList.remove("has-note");
    }
}

// MediaPipe Face Detection Loop
async function detectionLoop() {
    if (!stream || !faceDetector || isProcessing) return;
    
    const ctx = canvasOverlay.getContext("2d");
    ctx.clearRect(0, 0, canvasOverlay.width, canvasOverlay.height);
    
    if (webcam.currentTime !== lastVideoTime) {
        lastVideoTime = webcam.currentTime;
        
        const results = faceDetector.detectForVideo(webcam, performance.now());
        const detections = results.detections || [];
        
        if (detections.length > 0) {
            // Face is detected in this frame
            if (faceDetectedStartTime === null) {
                faceDetectedStartTime = performance.now();
            }
            
            const elapsedTime = performance.now() - faceDetectedStartTime;
            const progressRatio = Math.min(elapsedTime / DETECTION_STABILITY_MS, 1);
            
            // Draw face bounding box and scanning status
            detections.forEach(det => {
                const { originX, originY, width, height } = det.boundingBox;
                
                // Draw a beautiful neon bounding box around detected face
                ctx.strokeStyle = `rgba(59, 130, 246, ${0.4 + progressRatio * 0.6})`;
                ctx.lineWidth = 4;
                ctx.shadowColor = "rgba(59, 130, 246, 0.5)";
                ctx.shadowBlur = 15;
                ctx.strokeRect(originX, originY, width, height);
                
                // Draw corners to make it look premium
                ctx.strokeStyle = "#10b981";
                ctx.shadowColor = "#10b981";
                ctx.lineWidth = 6;
                const cornerLen = 15;
                
                // Top-Left
                ctx.beginPath();
                ctx.moveTo(originX, originY + cornerLen);
                ctx.lineTo(originX, originY);
                ctx.lineTo(originX + cornerLen, originY);
                ctx.stroke();
                
                // Top-Right
                ctx.beginPath();
                ctx.moveTo(originX + width - cornerLen, originY);
                ctx.lineTo(originX + width, originY);
                ctx.lineTo(originX + width, originY + cornerLen);
                ctx.stroke();
                
                // Bottom-Left
                ctx.beginPath();
                ctx.moveTo(originX, originY + height - cornerLen);
                ctx.lineTo(originX, originY + height);
                ctx.lineTo(originX + cornerLen, originY + height);
                ctx.stroke();
                
                // Bottom-Right
                ctx.beginPath();
                ctx.moveTo(originX + width - cornerLen, originY + height);
                ctx.lineTo(originX + width, originY + height);
                ctx.lineTo(originX + width, originY + height - cornerLen);
                ctx.stroke();
                
                // Reset shadow
                ctx.shadowBlur = 0;
                
                // Scanning Progress bar above the box
                ctx.fillStyle = "rgba(11, 15, 25, 0.6)";
                ctx.fillRect(originX, originY - 30, width, 22);
                
                ctx.fillStyle = "#10b981";
                ctx.fillRect(originX, originY - 12, width * progressRatio, 4);
                
                // Draw unmirrored text
                ctx.save();
                ctx.translate(originX + width / 2, originY - 19);
                ctx.scale(-1, 1);
                ctx.fillStyle = "#ffffff";
                ctx.font = "bold 11px Outfit, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(`MEMINDAI WAJAH... ${Math.round(progressRatio * 100)}%`, 0, 0);
                ctx.restore();
            });
            
            btnStartAttendance.textContent = `Memindai Wajah... ${Math.round(progressRatio * 100)}%`;
            
            // Check if face was held long enough to complete attendance
            if (elapsedTime >= DETECTION_STABILITY_MS) {
                handleAttendanceSuccess();
                return; // Stop loop
            }
        } else {
            // Face lost in this frame, reset timer
            faceDetectedStartTime = null;
            btnStartAttendance.textContent = "Menunggu Wajah...";
        }
    }
    
    if (stream) {
        activeDetectionLoop = requestAnimationFrame(detectionLoop);
    }
}

// Attendance Logic Result Handlers
async function handleAttendanceSuccess() {
    if (isProcessing) return;
    isProcessing = true;
    
    // Try to extract face descriptor BEFORE stopping camera
    let matchedEmployee = null;
    
    if (faceApiReady && webcam && webcam.videoWidth > 0) {
        if (Object.keys(faceDescriptors).length === 0) {
            console.warn("Face recognition skipped because there are no registered face descriptors.");
        } else {
            try {
                const faceImageData = await getFaceFromVideoFrame(webcam);
                if (faceImageData) {
                    const descriptor = await extractFaceDescriptor(faceImageData);
                    if (descriptor) {
                        const match = matchFaceDescriptor(descriptor);
                        if (match && match.employee) {
                            matchedEmployee = match.employee;
                            console.log("Face matched to:", matchedEmployee.name, "Distance:", match.distance);
                        }
                    }
                }
            } catch (err) {
                console.error("Error during face recognition:", err);
            }
        }
    }
    
    // NOW stop camera and reset UI
    stopCamera();
    resetUI();
    
    // If face recognition failed or no match, reject attendance
    if (!matchedEmployee) {
        console.log("Face recognition failed or no match found");
        showUnrecognized();
        return;
    }
    
    const employee = matchedEmployee;
    
    // Pengaturan Jam Masuk & Toleransi dinamis
    const settings = getSettings();
    const [workHour, workMin] = settings.workTime.split(':').map(Number);
    const toleranceMin = Number(settings.tolerance);
    
    const now = new Date();
    const currentHour = simulatedHour !== null ? simulatedHour : now.getHours();
    const currentMinute = simulatedMinute !== null ? simulatedMinute : now.getMinutes();
    const currentSecond = now.getSeconds();
    
    // Tentukan batas waktu tepat waktu
    const limitMinutes = workHour * 60 + workMin + toleranceMin;
    const currentTotalMinutes = currentHour * 60 + currentMinute;
    
    const isLate = currentTotalMinutes > limitMinutes;
    
    // Catat log absensi ke localStorage
    const logs = JSON.parse(localStorage.getItem('absensi_logs')) || [];
    const formattedDate = formatDateConsistent(now);
    const timeString = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}:${String(currentSecond).padStart(2, '0')}`;
    
    const newLog = {
        id: 'LOG-' + Date.now(),
        name: employee.name,
        role: employee.role,
        nik: employee.nik,
        avatar: employee.avatar,
        date: formattedDate,
        time: timeString,
        status: isLate ? "Terlambat" : "Tepat Waktu",
        overridden: false,
        originalStatus: isLate ? "Terlambat" : "Tepat Waktu"
    };
    logs.unshift(newLog);
    localStorage.setItem('absensi_logs', JSON.stringify(logs));
    
    showRecognized(employee, isLate);
}

function handleAttendanceFail() {
    if (isProcessing) return;
    isProcessing = true;
    stopCamera();
    resetUI();
    showUnrecognized();
}

function showNotification(type, title, desc) {
    notificationBar.className = "notification-bar";
    notificationBar.classList.add(`noti-${type}`);
    
    notiIcon.innerHTML = svgIcons[type];
    notiTitle.textContent = title;
    notiDesc.textContent = desc;
    
    notificationBar.classList.add("show");
    
    if (notificationHideTimer) {
        clearTimeout(notificationHideTimer);
    }
    
    notificationHideTimer = setTimeout(() => {
        hideNotification();
        notificationHideTimer = null;
    }, 5000);
}

function hideNotification() {
    notificationBar.classList.remove("show");
}

function showUnrecognized() {
    showNotification("danger", "Wajah Tidak Dikenal", "Sistem tidak dapat mengenali wajah Anda. Silakan coba lagi.");
    
    identityEmpty.style.display = "flex";
    identityContent.style.display = "none";
    
    cameraPlaceholder.style.borderColor = "var(--color-danger)";
    setTimeout(() => {
        cameraPlaceholder.style.borderColor = "var(--glass-border)";
    }, 1000);
}

function showRecognized(employee, isLate) {
    let statusText = "";
    let badgeClass = "";
    let notiType = "";
    let notiTitleText = "";
    let notiDescText = "";
    
    const timeString = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    
    if (isLate) {
        statusText = "Terlambat";
        badgeClass = "badge-warning";
        notiType = "warning";
        notiTitleText = "Presensi Terlambat";
        notiDescText = `${employee.name} berhasil melakukan presensi pada ${timeString} (Terlambat).`;
    } else {
        statusText = "Tepat Waktu";
        badgeClass = "badge-success";
        notiType = "success";
        notiTitleText = "Presensi Berhasil";
        notiDescText = `${employee.name} berhasil melakukan presensi pada ${timeString}.`;
    }
    
    showNotification(notiType, notiTitleText, notiDescText);
    
    identityEmpty.style.display = "none";
    identityContent.style.display = "flex";
    
    employeeImg.src = employee.avatar;
    employeeImg.style.display = "block";
    
    const avatarSvg = identityContent.querySelector("svg.placeholder");
    if (avatarSvg) avatarSvg.style.display = "none";
    
    employeeName.textContent = employee.name;
    employeeRole.textContent = employee.role;
    employeeId.textContent = `ID Pegawai: ${employee.nik}`;
    
    statusBadge.textContent = statusText;
    statusBadge.className = `status-badge ${badgeClass}`;
    statusBadge.style.display = "inline-block";

    if (employee.note && noteCardBody) {
        noteCardBody.textContent = employee.note;
        noteCardBody.classList.add("has-note");
    } else if (noteCardBody) {
        noteCardBody.textContent = "";
        noteCardBody.classList.remove("has-note");
    }
}

// Modal Admin Handlers
btnAdminLogin.addEventListener("click", () => {
    if (localStorage.getItem('absensi_admin_logged_in') === 'true') {
        window.location.href = "admin.html";
    } else {
        modalAdmin.classList.add("show");
        modalAlert.style.display = "none";
        usernameInput.value = "";
        passwordInput.value = "";
    }
});

btnCloseModal.addEventListener("click", () => {
    modalAdmin.classList.remove("show");
});

modalAdmin.addEventListener("click", (e) => {
    if (e.target === modalAdmin) {
        modalAdmin.classList.remove("show");
    }
});

adminLoginForm.addEventListener("submit", () => {
    const username = usernameInput.value;
    const password = passwordInput.value;
    
    if (username === "admin" && password === "admin123") {
        modalAdmin.classList.remove("show");
        localStorage.setItem('absensi_admin_logged_in', 'true');
        window.location.href = "admin.html";
    } else {
        modalAlert.style.display = "block";
    }
});

// 2-Step Attendance Flow (Verify Location first, then open camera)
async function handleStartAttendanceClick() {
    if (!isModelLoaded) return;
    const settings = getSettings();
    if (settings.disableAttendance) return;

    if (settings.enableLocationLock && !isLocationVerified) {
        btnStartAttendance.disabled = true;
        btnStartAttendance.textContent = "Memverifikasi Lokasi...";
        const _phTitle = cameraPlaceholder.querySelector("h3");
        const _phDesc = cameraPlaceholder.querySelector("p");
        if (_phTitle) _phTitle.textContent = "Sedang Memverifikasi Lokasi...";
        if (_phDesc) _phDesc.textContent = "Harap tunggu, sistem sedang memeriksa koordinat GPS Anda terhadap area kantor.";

        try {
            let userLat, userLng;

            if (simulatedGps === "inside") {
                userLat = Number(settings.officeLat);
                userLng = Number(settings.officeLng);
            } else if (simulatedGps === "outside") {
                // Shift coordinates to exceed radius based on officeRadius + 50 meters
                const officeRadius = Number(settings.officeRadius) || 50;
                const targetDistance = officeRadius + 50;
                userLat = Number(settings.officeLat) + (targetDistance / 111000);
                userLng = Number(settings.officeLng);
            } else {
                const position = await getCurrentLocation();
                userLat = position.coords.latitude;
                userLng = position.coords.longitude;
            }

            const officeLat = Number(settings.officeLat);
            const officeLng = Number(settings.officeLng);
            const maxRadius = Number(settings.officeRadius) || 50;

            const distance = calculateDistance(userLat, userLng, officeLat, officeLng);

            if (distance > maxRadius) {
                isLocationVerified = false;
                showNotification("danger", "Di Luar Jangkauan", `Jarak Anda: ${Math.round(distance)}m dari kantor (Radius maks: ${maxRadius}m). Absensi dikunci!`);
                const phTitleFail = cameraPlaceholder.querySelector("h3");
                const phDescFail = cameraPlaceholder.querySelector("p");
                if (phTitleFail) phTitleFail.textContent = "Lokasi Di Luar Jangkauan";
                if (phDescFail) phDescFail.textContent = `Anda berada ${Math.round(distance)}m dari kantor. Radius maksimal yang diizinkan adalah ${maxRadius}m. Pindah ke area kantor lalu coba lagi.`;
                btnStartAttendance.disabled = false;
                btnStartAttendance.innerHTML = getStartButtonHtml("Verifikasi Lokasi", "gps");
                return;
            } else {
                isLocationVerified = true;
                showNotification("success", "Lokasi Sesuai", `Lokasi Anda terverifikasi di area kantor (${Math.round(distance)}m). Silakan tekan tombol sekali lagi.`);
                const phTitleOk = cameraPlaceholder.querySelector("h3");
                const phDescOk = cameraPlaceholder.querySelector("p");
                if (phTitleOk) phTitleOk.textContent = "Lokasi Terverifikasi ✓";
                if (phDescOk) phDescOk.textContent = `GPS Anda terdeteksi dalam area kantor (${Math.round(distance)}m). Klik tombol di bawah untuk membuka kamera dan memindai wajah.`;
                btnStartAttendance.disabled = false;
                btnStartAttendance.innerHTML = getStartButtonHtml("Mulai Absen", "camera");
                updatePlaceholderIcon("camera");
                return;
            }
        } catch (locErr) {
            console.error("Gagal mendapatkan lokasi:", locErr);
            isLocationVerified = false;
            showNotification("danger", "Akses Lokasi Diperlukan", "Gagal mendapatkan lokasi GPS Anda. Aktifkan lokasi dan beri izin akses pada browser Anda.");
            const phTitleErr = cameraPlaceholder.querySelector("h3");
            const phDescErr = cameraPlaceholder.querySelector("p");
            if (phTitleErr) phTitleErr.textContent = "Gagal Membaca GPS";
            if (phDescErr) phDescErr.textContent = "Browser tidak dapat mengakses GPS. Pastikan izin lokasi sudah diaktifkan lalu coba lagi.";
            btnStartAttendance.disabled = false;
            btnStartAttendance.innerHTML = getStartButtonHtml("Verifikasi Lokasi", "gps");
            updatePlaceholderIcon("gps");
            return;
        }
    }

    startCameraFlow();
}

// Start button listener
btnStartAttendance.addEventListener("click", handleStartAttendanceClick);

// Add a test panel to easily test "Tepat Waktu" vs "Terlambat" regardless of current local hour
function addTestSimulationPanel() {
    const footer = document.querySelector("footer");
    if (footer) {
        const testDiv = document.createElement("div");
        testDiv.id = "simulationPanel";
        testDiv.style.marginTop = "15px";
        testDiv.style.marginBottom = "10px";
        testDiv.style.display = "flex";
        testDiv.style.flexDirection = "column";
        testDiv.style.alignItems = "center";
        testDiv.style.gap = "10px";
        testDiv.style.fontSize = "0.85rem";

        const settings = getSettings();
        const [workHour, workMin] = settings.workTime.split(':').map(Number);
        const toleranceMin = Number(settings.tolerance);
        const officeRadius = Number(settings.officeRadius) || 50;

        // 1. Tepat Waktu: 30 menit sebelum Jam Masuk
        let onTimeTotalMin = (workHour * 60 + workMin) - 30;
        if (onTimeTotalMin < 0) onTimeTotalMin = 0;
        const onTimeHour = Math.floor(onTimeTotalMin / 60);
        const onTimeMin = onTimeTotalMin % 60;
        const onTimeVal = `${onTimeHour}:${onTimeMin}`;
        const onTimeText = `${String(onTimeHour).padStart(2, '0')}:${String(onTimeMin).padStart(2, '0')}`;

        // 2. Terlambat: Jam Masuk + Toleransi + 15 menit
        let lateTotalMin = (workHour * 60 + workMin) + toleranceMin + 15;
        const lateHour = Math.floor(lateTotalMin / 60) % 24;
        const lateMin = lateTotalMin % 60;
        const lateVal = `${lateHour}:${lateMin}`;
        const lateText = `${String(lateHour).padStart(2, '0')}:${String(lateMin).padStart(2, '0')}`;

        testDiv.innerHTML = `
            <div id="timeSimRow" style="display: flex; justify-content: center; gap: 15px; flex-wrap: wrap;">
                <span style="color: var(--text-muted)">Mode Uji Coba Simulasi Waktu:</span>
                <label style="cursor:pointer; color: #93c5fd"><input type="radio" name="timeSim" value="auto" checked style="margin-right:4px">Ikut Jam Sistem</label>
                <label style="cursor:pointer; color: var(--color-success)"><input type="radio" name="timeSim" value="${onTimeVal}" style="margin-right:4px">Paksa Tepat Waktu (${onTimeText})</label>
                <label style="cursor:pointer; color: var(--color-warning)"><input type="radio" name="timeSim" value="${lateVal}" style="margin-right:4px">Paksa Terlambat (${lateText})</label>
            </div>
            <div id="gpsSimRow" style="display: flex; justify-content: center; gap: 15px; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 8px; width: 100%;">
                <span style="color: var(--text-muted)">Simulasi Lokasi GPS:</span>
                <label style="cursor:pointer; color: #93c5fd"><input type="radio" name="gpsSim" value="auto" checked style="margin-right:4px">Ikut GPS Asli</label>
                <label style="cursor:pointer; color: var(--color-success)"><input type="radio" name="gpsSim" value="inside" style="margin-right:4px">Simulasi Dalam Kantor (Jarak: 0m)</label>
                <label style="cursor:pointer; color: var(--color-danger)"><input type="radio" name="gpsSim" value="outside" style="margin-right:4px">Simulasi Luar Kantor (Jarak: ${officeRadius}m+)</label>
            </div>
        `;
        footer.insertBefore(testDiv, footer.firstChild);
        
        // Control each row independently based on settings
        const timeSimRow = testDiv.querySelector("#timeSimRow");
        const gpsSimRow = testDiv.querySelector("#gpsSimRow");

        const timeVisible = settings.showSimulation !== false;
        const gpsVisible = settings.showGpsSimulation !== false;

        timeSimRow.style.display = timeVisible ? "flex" : "none";
        gpsSimRow.style.display = gpsVisible ? "flex" : "none";

        // Show whole panel only if at least one row is visible
        testDiv.style.display = (timeVisible || gpsVisible) ? "flex" : "none";
        
        testDiv.addEventListener("change", (e) => {
            if (e.target.name === "timeSim") {
                const val = e.target.value;
                if (val === "auto") {
                    simulatedHour = null;
                    simulatedMinute = null;
                } else {
                    const [h, m] = val.split(':').map(Number);
                    simulatedHour = h;
                    simulatedMinute = m;
                }
                updateClock();
            } else if (e.target.name === "gpsSim") {
                simulatedGps = e.target.value;
                resetUI();
            }
        });
    }
}

// Tampilkan teks batas jam masuk secara dinamis dari localStorage
function initWorkHourText() {
    const settings = getSettings();
    const alertText = document.querySelector(".info-alert p");
    if (alertText) {
        alertText.innerHTML = `Batas waktu masuk tepat waktu adalah pukul <strong>${settings.workTime}:00 WIB</strong> (Toleransi ${settings.tolerance} menit). Lewat dari jam tersebut akan dicatat terlambat.`;
    }
    checkAttendanceStatus();
}

// Inisialisasi aplikasi
window.addEventListener("DOMContentLoaded", () => {
    loadFaceDetector();
    addTestSimulationPanel();
    initWorkHourText();
});
