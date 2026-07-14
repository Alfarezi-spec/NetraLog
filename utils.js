// Shared utilities untuk app dan admin

export const DEFAULT_EMPLOYEES = [
    {
        name: "Budi Setiawan",
        role: "Software Engineer",
        nik: "202604019",
        avatar: "https://ui-avatars.com/api/?name=Budi+Setiawan&background=3b82f6&color=fff&size=150&font-size=0.33&bold=true"
    },
    {
        name: "Siti Aminah",
        role: "HR Specialist",
        nik: "202602005",
        avatar: "https://ui-avatars.com/api/?name=Siti+Aminah&background=ec4899&color=fff&size=150&font-size=0.33&bold=true",
        note: "Jangan sering telat ya!"
    },
    {
        name: "Rian Hidayat",
        role: "UI/UX Designer",
        nik: "202609042",
        avatar: "https://ui-avatars.com/api/?name=Rian+Hidayat&background=10b981&color=fff&size=150&font-size=0.33&bold=true"
    },
    {
        name: "Dewi Lestari",
        role: "Project Manager",
        nik: "202601001",
        avatar: "https://ui-avatars.com/api/?name=Dewi+Lestari&background=f59e0b&color=fff&size=150&font-size=0.33&bold=true"
    }
];

export function formatDateConsistent(date) {
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
}

export function initializeStorage() {
    if (!localStorage.getItem('absensi_employees')) {
        localStorage.setItem('absensi_employees', JSON.stringify(DEFAULT_EMPLOYEES));
    } else {
        const currentEmployees = JSON.parse(localStorage.getItem('absensi_employees'));
        let updated = false;
        currentEmployees.forEach(emp => {
            if (emp.nik === "202602005" && !emp.note) {
                emp.note = "Jangan sering telat ya!";
                updated = true;
            }
        });
        if (updated) {
            localStorage.setItem('absensi_employees', JSON.stringify(currentEmployees));
        }
    }
    if (!localStorage.getItem('absensi_settings')) {
        localStorage.setItem('absensi_settings', JSON.stringify({
            workTime: "08:00",
            tolerance: 0,
            showSimulation: true,
            announcement: ""
        }));
    }
}

export const getEmployees = () => JSON.parse(localStorage.getItem('absensi_employees')) || DEFAULT_EMPLOYEES;
export const saveEmployees = (data) => localStorage.setItem('absensi_employees', JSON.stringify(data));
export const getSettings = () => JSON.parse(localStorage.getItem('absensi_settings'));
export const saveSettings = (data) => localStorage.setItem('absensi_settings', JSON.stringify(data));
export const getLogs = () => JSON.parse(localStorage.getItem('absensi_logs')) || [];
export const saveLogs = (data) => localStorage.setItem('absensi_logs', JSON.stringify(data));
