
async function loadEmployeeProfile() {
    const message = document.getElementById('profile-message');
    const profile = document.getElementById('employee-profile');

    if (!message || !profile) {
        return;
    }

    try {
        const response = await fetch('/api/employee/profile', {
            credentials: 'same-origin',
            cache: 'no-store'
        });

        if (response.redirected) {
            window.location.assign('/login');
            return;
        }

        if (!response.ok) {
            throw new Error('Unable to load employee profile');
        }

        const employee = await response.json();

        const fullName = `${employee.first_name} ${employee.last_name}`;

        document.getElementById('welcome-message').textContent =
            `Welcome, ${fullName}!`;

        document.getElementById('employee-id').textContent =
            employee.employee_id;

        document.getElementById('employee-name').textContent =
            fullName;

        document.getElementById('employee-email').textContent =
            employee.email || 'Not available';

        document.getElementById('employee-department').textContent =
            employee.department || 'Not assigned';

        document.getElementById('employee-designation').textContent =
            employee.designation || 'Not assigned';

        message.hidden = true;
        profile.hidden = false;

    } 
    catch (error) {
        message.textContent = 'Unable to load employee information.';
        profile.hidden = true;
    }
}

document.addEventListener('DOMContentLoaded', loadEmployeeProfile); 
