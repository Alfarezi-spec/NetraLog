import { 
    DEFAULT_EMPLOYEES,
    formatDateConsistent, 
    getEmployees, 
    saveEmployees, 
    getSettings, 
    saveSettings,
    getLogs,
    saveLogs 
} from './utils.js';

console.log("admin.js loaded");

document.addEventListener("DOMContentLoaded", () => {
    console.log("admin.js DOMContentLoaded");
    // 1. Keamanan: Cek Status Login
    if (localStorage.getItem('absensi_admin_logged_in') !== 'true') {
        alert("Akses ditolak! Silakan login terlebih dahulu.");
        window.location.href = "index.html";
        return;
    }

    // Load face-api.js untuk face recognition jika belum ter-load melalui HTML statis
    if (typeof faceapi === 'undefined') {
        const scriptFaceApi = document.createElement('script');
        scriptFaceApi.src = '/face-api/face-api.min.js';
        scriptFaceApi.async = true;
        scriptFaceApi.type = 'text/javascript';
        
        scriptFaceApi.onload = () => {
            console.log("Face-api.js loaded in admin.js");
        };
        
        scriptFaceApi.onerror = (event) => {
            console.error("Failed to load face-api.js in admin.js", event);
        };
        
        document.head.appendChild(scriptFaceApi);
    } else {
        console.log("Face-api.js already loaded in admin.js");
    }

    // Face Recognition Helpers
    let faceApiReady = false;
    
    // Wait for face-api to be ready with model loading
    function waitForFaceApiReady() {
        return new Promise(async resolve => {
            const checkInterval = setInterval(async () => {
                if (typeof faceapi !== 'undefined' && 
                    faceapi.nets && 
                    typeof faceapi.detectSingleFace === 'function') {
                    
                    try {
                        clearInterval(checkInterval);
                        
                        // Load required models from local assets
                        console.log("Loading face-api models from local files in admin...");
                        const MODEL_URL = '/face-api/model/';
                        
                        await Promise.all([
                            faceapi.loadTinyFaceDetectorModel(MODEL_URL),
                            faceapi.loadFaceLandmarkModel(MODEL_URL),
                            faceapi.loadFaceRecognitionModel(MODEL_URL)
                        ]);
                        
                        console.log("Face-api.js models loaded in admin!");
                        faceApiReady = true;
                        resolve();
                    } catch (err) {
                        console.error("Error loading face-api models in admin:", err);
                        resolve();
                    }
                }
            }, 100);
            
            // Timeout setelah 60 detik
            setTimeout(() => {
                clearInterval(checkInterval);
                console.warn("Face API model loading timeout in admin");
                resolve();
            }, 60000);
        });
    }
    
    // Extract face descriptor from base64 image
    async function extractFaceDescriptorFromBase64(base64Image) {
        if (!faceApiReady) {
            console.warn("Face API not ready");
            return null;
        }
        
        try {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = async () => {
                    try {
                        console.log("Extracting descriptor from base64 image");
                        const detections = await faceapi
                            .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions())
                            .withFaceLandmarks()
                            .withFaceDescriptor();
                        
                        if (detections && detections.descriptor) {
                            console.log("Descriptor extracted, length:", detections.descriptor.length);
                            resolve(Array.from(detections.descriptor));
                        } else {
                            console.warn("No face descriptor returned from image detection");
                            resolve(null);
                        }
                    } catch (err) {
                        console.error("Error extracting descriptor:", err);
                        resolve(null);
                    }
                };
                img.onerror = (err) => {
                    console.error("Image failed to load for descriptor extraction", err);
                    resolve(null);
                };
                img.src = base64Image;
            });
        } catch (err) {
            console.error("Error in extractFaceDescriptorFromBase64:", err);
            return null;
        }
    }
    
    // Save face descriptor for employee
    function saveFaceDescriptorForEmployee(nik, descriptor) {
        try {
            let faceDescriptors = JSON.parse(localStorage.getItem('absensi_face_descriptors')) || {};
            
            if (!faceDescriptors[nik]) {
                faceDescriptors[nik] = [];
            }
            
            // Store multiple descriptors per employee for better matching
            faceDescriptors[nik].push(descriptor);
            
            // Keep only last 3 descriptors per employee
            if (faceDescriptors[nik].length > 3) {
                faceDescriptors[nik] = faceDescriptors[nik].slice(-3);
            }
            
            localStorage.setItem('absensi_face_descriptors', JSON.stringify(faceDescriptors));
            console.log("Saved face descriptors for", nik, "total now", faceDescriptors[nik].length);
            console.log("Current all face descriptors:", faceDescriptors);
            return true;
        } catch (err) {
            console.error("Error saving face descriptor:", err);
            return false;
        }
    }
    
    // Delete face descriptors for employee
    function deleteFaceDescriptorsForEmployee(nik) {
        try {
            let faceDescriptors = JSON.parse(localStorage.getItem('absensi_face_descriptors')) || {};
            delete faceDescriptors[nik];
            localStorage.setItem('absensi_face_descriptors', JSON.stringify(faceDescriptors));
            return true;
        } catch (err) {
            console.error("Error deleting face descriptors:", err);
            return false;
        }
    }

    // Initialize face-api
    waitForFaceApiReady();


    // Inisialisasi awal ke localStorage jika kosong
    if (!localStorage.getItem('absensi_employees')) {
        saveEmployees(defaultEmployees);
    }

    // Helper Toast Notification
    function showToast(type, title, desc) {
        let toastContainer = document.getElementById("toastContainer");
        if (!toastContainer) {
            toastContainer = document.createElement("div");
            toastContainer.id = "toastContainer";
            toastContainer.style.position = "fixed";
            toastContainer.style.top = "20px";
            toastContainer.style.right = "20px";
            toastContainer.style.zIndex = "9999";
            toastContainer.style.display = "flex";
            toastContainer.style.flexDirection = "column";
            toastContainer.style.gap = "10px";
            document.body.appendChild(toastContainer);
        }

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        
        const iconSvg = type === "success" 
            ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`
            : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;

        toast.innerHTML = `
            <div class="toast-icon">${iconSvg}</div>
            <div class="toast-content">
                <div class="toast-title">${title}</div>
                <div class="toast-desc">${desc}</div>
            </div>
        `;

        toastContainer.appendChild(toast);

        // Auto remove after 3.5s
        setTimeout(() => {
            toast.style.animation = "toastFadeOut 0.3s forwards";
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3500);
    }

    // Helper Custom Confirm Modal
    function showConfirm({ title, message, type, onConfirm, onCancel }) {
        const modalConfirm = document.getElementById("modalConfirm");
        const confirmTitle = document.getElementById("confirmTitle");
        const confirmMessage = document.getElementById("confirmMessage");
        const confirmIconWrapper = document.getElementById("confirmIconWrapper");
        const confirmIcon = document.getElementById("confirmIcon");
        const btnConfirmYes = document.getElementById("btnConfirmYes");
        const btnConfirmNo = document.getElementById("btnConfirmNo");

        confirmTitle.textContent = title;
        confirmMessage.textContent = message;

        // Reset wrapper styles
        confirmIconWrapper.className = "";
        btnConfirmYes.className = "btn-primary";
        btnConfirmYes.style.background = "";
        btnConfirmYes.style.boxShadow = "";

        if (type === "danger") {
            // Danger icon style (Red)
            confirmIconWrapper.style.background = "var(--color-danger-glow)";
            confirmIconWrapper.style.color = "var(--color-danger)";
            confirmIconWrapper.style.border = "1px solid rgba(239, 68, 68, 0.2)";
            confirmIcon.innerHTML = `<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>`;
            
            // Danger button style
            btnConfirmYes.style.background = "linear-gradient(135deg, var(--color-danger), #dc2626)";
            btnConfirmYes.style.boxShadow = "0 4px 15px rgba(239, 68, 68, 0.3)";
        } else {
            // Info / Warning icon style (Blue/Orange)
            confirmIconWrapper.style.background = "var(--color-primary-glow)";
            confirmIconWrapper.style.color = "var(--color-primary)";
            confirmIconWrapper.style.border = "1px solid rgba(59, 130, 246, 0.2)";
            confirmIcon.innerHTML = `<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>`;
            
            // Primary button style
            btnConfirmYes.style.background = "linear-gradient(135deg, var(--color-primary), #6366f1)";
            btnConfirmYes.style.boxShadow = "0 4px 15px rgba(59, 130, 246, 0.3)";
        }

        // Clean up previous event listeners by cloning nodes
        const newBtnYes = btnConfirmYes.cloneNode(true);
        const newBtnNo = btnConfirmNo.cloneNode(true);
        btnConfirmYes.parentNode.replaceChild(newBtnYes, btnConfirmYes);
        btnConfirmNo.parentNode.replaceChild(newBtnNo, btnConfirmNo);

        const closeModal = () => {
            modalConfirm.classList.remove("show");
        };

        newBtnYes.addEventListener("click", () => {
            closeModal();
            if (onConfirm) onConfirm();
        });

        newBtnNo.addEventListener("click", () => {
            closeModal();
            if (onCancel) onCancel();
        });

        // Click outside to close
        const outsideClickListener = (e) => {
            if (e.target === modalConfirm) {
                closeModal();
                if (onCancel) onCancel();
                modalConfirm.removeEventListener("click", outsideClickListener);
            }
        };
        modalConfirm.addEventListener("click", outsideClickListener);

        modalConfirm.classList.add("show");
    }

    // 3. Tab Switching Navigation
    const menuItems = document.querySelectorAll(".menu-item");
    const tabs = document.querySelectorAll(".tab-content");
    const pageTitle = document.getElementById("pageTitle");
    const pageSubtitle = document.getElementById("pageSubtitle");

    const tabMeta = {
        dashboard: {
            title: "Dashboard Kehadiran",
            subtitle: "Statistik kehadiran harian karyawan berdasarkan hasil deteksi kamera AI."
        },
        employees: {
            title: "Manajemen Data Karyawan",
            subtitle: "Daftarkan karyawan baru dan kelola foto dataset wajah untuk pelatihan AI."
        },
        attendance: {
            title: "Rekap Log Absensi",
            subtitle: "Daftar riwayat presensi harian, koreksi status absensi, dan ekspor laporan."
        },
        settings: {
            title: "Pengaturan Sistem AI",
            subtitle: "Atur toleransi waktu masuk, jam kerja, dan preferensi tampilan simulasi."
        }
    };

    menuItems.forEach(item => {
        item.addEventListener("click", () => {
            const tabId = item.getAttribute("data-tab");
            
            // Toggle active menu class
            menuItems.forEach(m => m.classList.remove("active"));
            item.classList.add("active");

            // Toggle active tab content
            tabs.forEach(t => t.classList.remove("active"));
            document.getElementById(`tab-${tabId}`).classList.add("active");

            // Update titles
            pageTitle.textContent = tabMeta[tabId].title;
            pageSubtitle.textContent = tabMeta[tabId].subtitle;

            // Refresh tab specific data
            if (tabId === "dashboard") renderDashboard();
            if (tabId === "employees") renderEmployees();
            if (tabId === "attendance") renderLogs();
            if (tabId === "settings") loadSettingsForm();
        });
    });

    // 4. LOGOUT ACTION
    const btnLogout = document.getElementById("btnLogout");
    btnLogout.addEventListener("click", () => {
        localStorage.removeItem('absensi_admin_logged_in');
        window.location.href = "index.html";
    });


    // ==========================================
    // MODULE: DASHBOARD
    // ==========================================
    function renderDashboard() {
        const employees = getEmployees();
        const logs = getLogs();
        
        // Dapatkan log hari ini saja
        const todayStr = formatDateConsistent(new Date());
        const todayLogs = logs.filter(log => log.date === todayStr);

        const totalEmployees = employees.length;
        
        // Hitung Hadir, Terlambat, dan Tepat Waktu
        let onTimeCount = 0;
        let lateCount = 0;
        
        // Track NIK unik yang sudah absen hari ini
        const attendedNiks = new Set();

        todayLogs.forEach(log => {
            if (!attendedNiks.has(log.nik)) {
                attendedNiks.add(log.nik);
                if (log.status === "Terlambat") {
                    lateCount++;
                } else {
                    onTimeCount++;
                }
            }
        });

        const presentCount = onTimeCount + lateCount;
        const absentCount = Math.max(0, totalEmployees - presentCount);

        // Render Values
        document.getElementById("stat-total-employees").textContent = totalEmployees;
        document.getElementById("stat-total-ontime").textContent = onTimeCount;
        document.getElementById("stat-total-late").textContent = lateCount;
        document.getElementById("stat-total-absent").textContent = absentCount;

        // Render Graphic Chart Bars
        const maxVal = Math.max(totalEmployees, 1);
        document.getElementById("bar-ontime").style.height = `${(onTimeCount / maxVal) * 100}%`;
        document.getElementById("bar-late").style.height = `${(lateCount / maxVal) * 100}%`;
        document.getElementById("bar-absent").style.height = `${(absentCount / maxVal) * 100}%`;

        // Render Circular Progress
        const rate = totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;
        const progressEl = document.getElementById("attendanceProgress");
        document.getElementById("progressPercent").textContent = `${rate}%`;
        progressEl.style.background = `conic-gradient(var(--color-success) ${rate * 3.6}deg, rgba(255,255,255,0.05) 0deg)`;
    }


    // ==========================================
    // MODULE: DATA KARYAWAN (CRUD)
    // ==========================================
    const employeesGridContainer = document.getElementById("employeesGridContainer");
    const searchEmployees = document.getElementById("searchEmployees");
    const btnOpenAddModal = document.getElementById("btnOpenAddModal");
    const modalEmployee = document.getElementById("modalEmployee");
    const btnCloseEmployeeModal = document.getElementById("btnCloseEmployeeModal");
    const btnCancelEmployee = document.getElementById("btnCancelEmployee");
    const employeeForm = document.getElementById("employeeForm");
    const employeeModalTitle = document.getElementById("employeeModalTitle");
    
    // Photo upload elements
    const faceUploadZone = document.getElementById("faceUploadZone");
    const empPhotoFile = document.getElementById("empPhotoFile");
    const avatarPreview = document.getElementById("avatarPreview");
    const uploadStatusText = document.getElementById("uploadStatusText");
    const employeeIndexInput = document.getElementById("employeeIndex");
    
    let currentUploadedPhotoBase64 = "";

    function renderEmployees() {
        const employees = getEmployees();
        const filterText = searchEmployees.value.toLowerCase();
        employeesGridContainer.innerHTML = "";

        const filtered = employees.filter(emp => 
            emp.name.toLowerCase().includes(filterText) || 
            emp.nik.toLowerCase().includes(filterText)
        );

        if (filtered.length === 0) {
            employeesGridContainer.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">
                    Tidak ada data karyawan ditemukan.
                </div>
            `;
            return;
        }

        filtered.forEach((emp, index) => {
            const card = document.createElement("div");
            card.className = "employee-card";
            
            card.innerHTML = `
                <img class="employee-card-avatar" src="${emp.avatar}" alt="${emp.name}">
                <div class="employee-card-name">${emp.name}</div>
                <div class="employee-card-role">${emp.role}</div>
                <div class="employee-card-nik">ID Pegawai: ${emp.nik}</div>
                <div class="employee-card-actions">
                    <button class="btn-card-action btn-card-edit" data-index="${index}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                        Edit
                    </button>
                    <button class="btn-card-action btn-card-delete" data-index="${index}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                        Hapus
                    </button>
                </div>
                ${emp.note ? `<div class="employee-card-note"><span class="employee-card-note-label">Catatan:</span> ${emp.note}</div>` : ''}
            `;
            employeesGridContainer.appendChild(card);
        });

        // Add event listeners to edit/delete buttons
        document.querySelectorAll(".btn-card-edit").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const idx = e.currentTarget.getAttribute("data-index");
                openEditEmployeeModal(idx);
            });
        });

        document.querySelectorAll(".btn-card-delete").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const idx = e.currentTarget.getAttribute("data-index");
                deleteEmployee(idx);
            });
        });
    }

    searchEmployees.addEventListener("input", renderEmployees);

    // Modal Add/Edit Actions
    btnOpenAddModal.addEventListener("click", () => {
        employeeModalTitle.textContent = "Tambah Karyawan Baru";
        employeeForm.reset();
        employeeIndexInput.value = "";
        currentUploadedPhotoBase64 = "";
        
        // Reset upload zone UI
        avatarPreview.style.display = "none";
        avatarPreview.src = "";
        uploadStatusText.style.display = "block";
        const svgIcon = faceUploadZone.querySelector("svg");
        if (svgIcon) svgIcon.style.display = "block";
        
        modalEmployee.classList.add("show");
    });

    const closeEmployeeModal = () => {
        modalEmployee.classList.remove("show");
    };

    btnCloseEmployeeModal.addEventListener("click", closeEmployeeModal);
    btnCancelEmployee.addEventListener("click", closeEmployeeModal);

    // Uploader File Reader (Base64)
    faceUploadZone.addEventListener("click", () => empPhotoFile.click());
    empPhotoFile.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                alert("Ukuran file terlalu besar! Maksimal 5MB.");
                return;
            }
            const reader = new FileReader();
            reader.onload = (event) => {
                currentUploadedPhotoBase64 = event.target.result;
                
                // Show preview
                avatarPreview.src = currentUploadedPhotoBase64;
                avatarPreview.style.display = "block";
                uploadStatusText.style.display = "none";
                const svgIcon = faceUploadZone.querySelector("svg");
                if (svgIcon) svgIcon.style.display = "none";
            };
            reader.readAsDataURL(file);
        }
    });

    // CRUD: Save (Add/Edit)
    employeeForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = document.getElementById("empName").value.trim();
        const role = document.getElementById("empRole").value.trim();
        const nik = document.getElementById("empNik").value.trim();
        const note = document.getElementById("empNote").value.trim();
        const idx = employeeIndexInput.value;

        if (!name || !role || !nik) {
            showToast("error", "Gagal", "Harap lengkapi semua bidang!");
            return;
        }

        const employees = getEmployees();
        
        // Generate default avatar if no custom photo uploaded
        let avatar = currentUploadedPhotoBase64;
        if (!avatar) {
            if (idx !== "") {
                avatar = employees[idx].avatar; // keep old avatar
            } else {
                // Generate colorful initials avatar
                const colors = ["3b82f6", "ec4899", "10b981", "f59e0b", "8b5cf6", "06b6d4"];
                const randColor = colors[Math.floor(Math.random() * colors.length)];
                avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=${randColor}&color=fff&size=150&font-size=0.33&bold=true`;
            }
        }

        const employeeData = { name, role, nik, avatar, note };

        if (idx !== "") {
            // Edit Mode
            const oldNik = employees[idx].nik;
            employees[idx] = employeeData;
            
            // If NIK changed, delete old face descriptors
            if (oldNik !== nik) {
                deleteFaceDescriptorsForEmployee(oldNik);
            }
            
            showToast("success", "Berhasil", "Data karyawan berhasil diperbarui!");
        } else {
            // Add Mode
            // NIK uniqueness check
            if (employees.some(emp => emp.nik === nik)) {
                showToast("error", "Gagal", "ID Pegawai sudah terdaftar dalam sistem!");
                return;
            }
            employees.push(employeeData);
            showToast("success", "Berhasil", "Karyawan baru berhasil ditambahkan!");
        }

        // Extract and save face descriptor if photo was uploaded
        if (currentUploadedPhotoBase64 && currentUploadedPhotoBase64.startsWith("data:")) {
            try {
                console.log("Attempting face descriptor extraction on save. faceApiReady=", faceApiReady, "hasImage=", !!currentUploadedPhotoBase64);
                await waitForFaceApiReady();
                console.log("After waitForFaceApiReady: faceApiReady=", faceApiReady, "typeof faceapi=", typeof faceapi);
                if (!faceApiReady) {
                    showToast("error", "Face Recognition Tidak Siap", "Face-api belum siap. Muat ulang halaman admin dan coba lagi setelah beberapa detik.");
                } else {
                    showToast("success", "Proses", "Sedang menganalisis wajah untuk face recognition...");
                    const descriptor = await extractFaceDescriptorFromBase64(currentUploadedPhotoBase64);
                    console.log("Descriptor result:", descriptor && descriptor.length ? descriptor.length : descriptor);
                    if (descriptor) {
                        const saved = saveFaceDescriptorForEmployee(nik, descriptor);
                        if (saved) {
                            console.log("Face descriptor saved for:", nik);
                        } else {
                            console.warn("Failed to save face descriptor for:", nik);
                        }
                    } else {
                        console.warn("Could not extract face descriptor from image");
                        showToast("warning", "Perhatian", "Wajah tidak terdeteksi dalam foto. Silakan upload foto yang lebih jelas dengan wajah yang terlihat.");
                    }
                }
            } catch (err) {
                console.error("Error in face descriptor extraction:", err);
            }
        }

        saveEmployees(employees);
        closeEmployeeModal();
        renderEmployees();
    });

    function openEditEmployeeModal(index) {
        const employees = getEmployees();
        const emp = employees[index];

        employeeModalTitle.textContent = "Edit Data Karyawan";
        employeeIndexInput.value = index;
        document.getElementById("empName").value = emp.name;
        document.getElementById("empRole").value = emp.role;
        document.getElementById("empNik").value = emp.nik;
        document.getElementById("empNote").value = emp.note || "";
        
        // Show current avatar as preview
        currentUploadedPhotoBase64 = emp.avatar.startsWith("data:") ? emp.avatar : "";
        avatarPreview.src = emp.avatar;
        avatarPreview.style.display = "block";
        uploadStatusText.style.display = "none";
        const svgIcon = faceUploadZone.querySelector("svg");
        if (svgIcon) svgIcon.style.display = "none";

        modalEmployee.classList.add("show");
    }

    function deleteEmployee(index) {
        const employees = getEmployees();
        const emp = employees[index];
        showConfirm({
            title: "Hapus Karyawan",
            message: `Apakah Anda yakin ingin menghapus data karyawan "${emp.name}" secara permanen?`,
            type: "danger",
            onConfirm: () => {
                employees.splice(index, 1);
                saveEmployees(employees);
                
                // Delete face descriptors for this employee
                deleteFaceDescriptorsForEmployee(emp.nik);
                
                renderEmployees();
                showToast("success", "Hapus Berhasil", `Data karyawan "${emp.name}" berhasil dihapus.`);
            }
        });
    }


    // ==========================================
    // MODULE: REKAP ABSENSI LOGS
    // ==========================================
    const attendanceLogsContainer = document.getElementById("attendanceLogsContainer");
    const searchLogs = document.getElementById("searchLogs");
    const filterDateLogs = document.getElementById("filterDateLogs");
    const btnExportCSV = document.getElementById("btnExportCSV");

    // Default filter date to today
    const today = new Date();
    const todayYMD = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (filterDateLogs) {
        filterDateLogs.value = todayYMD;
    }

    function renderLogs() {
        const logs = getLogs();
        const filterText = searchLogs.value.toLowerCase();
        let selectedDateStr = "";
        
        if (filterDateLogs && filterDateLogs.value) {
            const dateParts = filterDateLogs.value.split('-'); // YYYY-MM-DD
            if (dateParts.length === 3) {
                selectedDateStr = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`; // DD/MM/YYYY
            }
        }
        
        attendanceLogsContainer.innerHTML = "";

        let filtered = logs.filter(log => 
            (log.name.toLowerCase().includes(filterText) || log.nik.toLowerCase().includes(filterText))
        );

        if (selectedDateStr) {
            filtered = filtered.filter(log => log.date === selectedDateStr);
        }

        // Sort by date descending, then time descending
        filtered.sort((a, b) => {
            const parseDateTime = (dateStr, timeStr) => {
                const dp = dateStr.split('/');
                const tp = timeStr.split(':');
                return new Date(dp[2], dp[1]-1, dp[0], tp[0] || 0, tp[1] || 0).getTime();
            };
            return parseDateTime(b.date, b.time) - parseDateTime(a.date, a.time);
        });

        if (filtered.length === 0) {
            attendanceLogsContainer.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">
                        Belum ada riwayat absensi untuk tanggal atau kriteria pencarian ini.
                    </td>
                </tr>
            `;
            return;
        }

        let currentGroupDate = null;

        filtered.forEach(log => {
            // Add date grouping header row
            if (currentGroupDate !== log.date) {
                currentGroupDate = log.date;
                const groupTr = document.createElement("tr");
                groupTr.innerHTML = `<td colspan="6" style="background: rgba(255,255,255,0.02); font-weight: 600; text-align: left; color: var(--text-primary); padding: 12px 16px; border-bottom: 1px solid var(--glass-border);">Rekap Tanggal: <span style="color: var(--color-primary);">${log.date}</span></td>`;
                attendanceLogsContainer.appendChild(groupTr);
            }

            const tr = document.createElement("tr");
            tr.id = `row-${log.id}`;

            const badgeClass = log.status === "Tepat Waktu" ? "badge-success" : "badge-warning";
            const overrideLabel = log.status === "Tepat Waktu" ? "Paksa Terlambat" : "Koreksi Hadir";

            tr.innerHTML = `
                <td>
                    <div class="table-avatar-cell">
                        <img class="table-avatar" src="${log.avatar}" alt="${log.name}">
                        <div class="table-avatar-info">
                            <span class="table-avatar-name">${log.name}</span>
                            <span class="table-avatar-role">${log.role}</span>
                        </div>
                    </div>
                </td>
                <td>${log.nik}</td>
                <td>${log.date}</td>
                <td>${log.time}</td>
                <td>
                    <span class="badge ${badgeClass}">
                        <div class="badge-dot"></div>
                        ${log.status}
                    </span>
                </td>
                <td style="text-align: right;">
                    <div style="display: flex; justify-content: flex-end; gap: 8px;">
                        <button class="btn-override btn-toggle-status" data-id="${log.id}">
                            ${overrideLabel}
                        </button>
                        <button class="btn-override" style="color: #f87171; border-color: rgba(239, 68, 68, 0.15); background: rgba(239, 68, 68, 0.05);" data-id="${log.id}" onclick="deleteLog('${log.id}')">
                            Hapus
                        </button>
                    </div>
                </td>
            `;
            attendanceLogsContainer.appendChild(tr);
        });

        // Add toggle action
        document.querySelectorAll(".btn-toggle-status").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const logId = e.currentTarget.getAttribute("data-id");
                toggleLogStatus(logId);
            });
        });
    }

    searchLogs.addEventListener("input", renderLogs);
    if (filterDateLogs) {
        filterDateLogs.addEventListener("change", renderLogs);
    }

    // Global delete log function (mounted to window for inline onclick)
    window.deleteLog = function(logId) {
        showConfirm({
            title: "Hapus Rekam Absensi",
            message: "Apakah Anda yakin ingin menghapus baris rekam absensi ini secara permanen?",
            type: "danger",
            onConfirm: () => {
                let logs = getLogs();
                logs = logs.filter(l => l.id !== logId);
                saveLogs(logs);
                renderLogs();
                showToast("success", "Hapus Berhasil", "Rekam absensi berhasil dihapus.");
            }
        });
    };

    function toggleLogStatus(logId) {
        const logs = getLogs();
        const log = logs.find(l => l.id === logId);
        
        if (log) {
            const nextStatus = log.status === "Tepat Waktu" ? "Terlambat" : "Tepat Waktu";
            const confirmTitle = nextStatus === "Tepat Waktu" ? "Koreksi Hadir" : "Paksa Terlambat";
            showConfirm({
                title: confirmTitle,
                message: `Apakah Anda yakin ingin mengubah status absensi "${log.name}" menjadi "${nextStatus}"?`,
                type: "info",
                onConfirm: () => {
                    log.status = nextStatus;
                    log.overridden = true;
                    saveLogs(logs);
                    renderLogs();
                    showToast("success", "Koreksi Status", `Status ${log.name} diubah menjadi ${log.status}.`);
                }
            });
        }
    }

    // EXPORT TO EXCEL CSV SIMULATION
    btnExportCSV.addEventListener("click", () => {
        const logs = getLogs();
        if (logs.length === 0) {
            showToast("error", "Ekspor Gagal", "Tidak ada data rekap absensi untuk diekspor!");
            return;
        }

        let csvContent = "data:text/csv;charset=utf-8,";
        // Header
        csvContent += "ID LOG,NAMA KARYAWAN,ID PEGAWAI,JABATAN,TANGGAL,JAM ABSENSI,STATUS,DIKOREKSI MANUAL\n";

        let filteredLogs = logs;
        if (filterDateLogs && filterDateLogs.value) {
            const dateParts = filterDateLogs.value.split('-');
            if (dateParts.length === 3) {
                const selectedDateStr = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
                filteredLogs = logs.filter(log => log.date === selectedDateStr);
            }
        }

        if (filteredLogs.length === 0) {
            showToast("error", "Ekspor Gagal", "Tidak ada data rekap absensi untuk tanggal ini!");
            return;
        }

        filteredLogs.forEach(log => {
            const row = [
                log.id,
                `"${log.name}"`,
                log.nik,
                `"${log.role}"`,
                log.date,
                log.time,
                log.status,
                log.overridden ? "YA" : "TIDAK"
            ].join(",");
            csvContent += row + "\n";
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `Rekap_Absensi_AI_${Date.now()}.csv`);
        document.body.appendChild(link); // Required for FF
        link.click();
        document.body.removeChild(link);
        showToast("success", "Ekspor Berhasil", "Berkas laporan absensi berhasil diunduh.");
    });


    // ==========================================
    // MODULE: SYSTEM CONFIG / SETTINGS
    // ==========================================
    const systemSettingsForm = document.getElementById("systemSettingsForm");
    const workTimeInput = document.getElementById("workTime");
    const toleranceInput = document.getElementById("tolerance");
    const showSimulationInput = document.getElementById("showSimulation");
    const showGpsSimulationInput = document.getElementById("showGpsSimulation");
    const disableAttendanceInput = document.getElementById("disableAttendance");
    const enableLocationLockInput = document.getElementById("enableLocationLock");
    const officeLatInput = document.getElementById("officeLat");
    const officeLngInput = document.getElementById("officeLng");
    const officeRadiusInput = document.getElementById("officeRadius");
    const announcementTextInput = document.getElementById("announcementText");
    const btnGetCurrentLocation = document.getElementById("btnGetCurrentLocation");

    function loadSettingsForm() {
        const settings = getSettings();
        workTimeInput.value = settings.workTime;
        toleranceInput.value = settings.tolerance;
        showSimulationInput.checked = settings.showSimulation;
        showGpsSimulationInput.checked = settings.showGpsSimulation !== false;
        disableAttendanceInput.checked = settings.disableAttendance || false;
        enableLocationLockInput.checked = settings.enableLocationLock || false;
        officeLatInput.value = settings.officeLat !== undefined ? settings.officeLat : "";
        officeLngInput.value = settings.officeLng !== undefined ? settings.officeLng : "";
        officeRadiusInput.value = settings.officeRadius !== undefined ? settings.officeRadius : "";
        announcementTextInput.value = settings.announcement || "";
    }

    if (btnGetCurrentLocation) {
        btnGetCurrentLocation.addEventListener("click", () => {
            btnGetCurrentLocation.disabled = true;
            btnGetCurrentLocation.innerHTML = "Meminta Lokasi GPS...";
            
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    officeLatInput.value = position.coords.latitude;
                    officeLngInput.value = position.coords.longitude;
                    if (!officeRadiusInput.value) {
                        officeRadiusInput.value = 50; // default 50m
                    }
                    btnGetCurrentLocation.disabled = false;
                    btnGetCurrentLocation.innerHTML = `
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 5px; vertical-align: middle;">
                            <circle cx="12" cy="12" r="10"></circle>
                            <circle cx="12" cy="12" r="3"></circle>
                            <line x1="12" y1="1" x2="12" y2="4"></line>
                            <line x1="12" y1="20" x2="12" y2="23"></line>
                            <line x1="1" y1="12" x2="4" y2="12"></line>
                            <line x1="20" y1="12" x2="23" y2="12"></line>
                        </svg>
                        Gunakan Lokasi Saya Saat Ini
                    `;
                    showToast("success", "Lokasi Berhasil Didapat", "Koordinat terisi otomatis berdasarkan GPS Anda.");
                },
                (error) => {
                    console.error("GPS error:", error);
                    btnGetCurrentLocation.disabled = false;
                    btnGetCurrentLocation.innerHTML = `
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 5px; vertical-align: middle;">
                            <circle cx="12" cy="12" r="10"></circle>
                            <circle cx="12" cy="12" r="3"></circle>
                            <line x1="12" y1="1" x2="12" y2="4"></line>
                            <line x1="12" y1="20" x2="12" y2="23"></line>
                            <line x1="1" y1="12" x2="4" y2="12"></line>
                            <line x1="20" y1="12" x2="23" y2="12"></line>
                        </svg>
                        Gunakan Lokasi Saya Saat Ini
                    `;
                    showToast("error", "Gagal Meminta Lokasi", "Pastikan GPS aktif dan izinkan browser mengakses lokasi.");
                },
                { enableHighAccuracy: true, timeout: 8000 }
            );
        });
    }

    systemSettingsForm.addEventListener("submit", () => {
        const workTime = workTimeInput.value;
        const tolerance = parseInt(toleranceInput.value) || 0;
        const showSimulation = showSimulationInput.checked;
        const showGpsSimulation = showGpsSimulationInput.checked;
        const disableAttendance = disableAttendanceInput.checked;
        const enableLocationLock = enableLocationLockInput.checked;
        const officeLat = parseFloat(officeLatInput.value) || 0;
        const officeLng = parseFloat(officeLngInput.value) || 0;
        const officeRadius = parseInt(officeRadiusInput.value) || 50;
        const announcement = announcementTextInput.value.trim();

        if (enableLocationLock && (officeLat === 0 || officeLng === 0)) {
            showToast("error", "Gagal Menyimpan", "Koordinat kantor harus diisi jika Kunci Lokasi GPS diaktifkan!");
            return;
        }

        saveSettings({ 
            workTime, 
            tolerance, 
            showSimulation,
            showGpsSimulation,
            disableAttendance,
            enableLocationLock,
            officeLat,
            officeLng,
            officeRadius,
            announcement
        });
        showToast("success", "Pengaturan Disimpan", "Konfigurasi sistem berhasil diperbarui.");
    });


    // INITIAL RENDERING OF ACTIVE TAB (DASHBOARD)
    renderDashboard();
});
