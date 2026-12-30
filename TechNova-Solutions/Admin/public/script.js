//const e = require("express");
let employees = [];

const table = document.getElementById('employee-table');
const tableBody = document.getElementById('employee-table-body');
const statusMessage = document.getElementById('status-message');
const searchInput = document.getElementById('employee-search');
const statusFilter = document.getElementById('status-filter');

function updateStatistics() {

    const activeEmployees = employees.filter(
        employee => employee.account_status === 'active'
    ).length;

    const inactiveEmployees = employees.filter(
        employee => employee.account_status === 'inactive'
    ).length;

    document.getElementById('total-employees').textContent =
        employees.length;

    document.getElementById('active-employees').textContent =
        activeEmployees;

    document.getElementById('inactive-employees').textContent =
        inactiveEmployees;
}

function renderEmployees(records) {

    tableBody.replaceChildren();

    statusMessage.classList.remove('error');

    if (records.length === 0) {

        table.hidden = true;
        statusMessage.textContent = 'No matching employees found.';
        return;
    }

    records.forEach(employee => {

        const row = document.createElement('tr');

        const verified =
            employee.email_verified === true ||
            employee.email_verified === 1;

        const values = [
            employee.employee_id,
            `${employee.first_name} ${employee.last_name}`,
            employee.email,
            employee.department,
            employee.designation,
            verified ? 'Verified' : 'Not Verified'
        ];

        values.forEach(value => {

            const cell = document.createElement('td');

            cell.textContent = value ?? 'N/A';

            row.appendChild(cell);
        });

        const statusCell = document.createElement('td');
        const badge = document.createElement('span');

        badge.classList.add('status-badge');

        if (employee.account_status === 'active') {

            badge.textContent = 'Active';
            badge.classList.add('status-active');

        } else if (employee.account_status === 'inactive') {

            badge.textContent = 'Inactive';
            badge.classList.add('status-inactive');

        } else {

            badge.textContent = 'Unknown';
            badge.classList.add('status-unknown');
        }

        statusCell.appendChild(badge);
        row.appendChild(statusCell);
        tableBody.appendChild(row);
    });

    table.hidden = false;

    statusMessage.textContent =
        `Showing ${records.length} of ${employees.length} loaded employees`;
}

function filterEmployees() {

    const search = searchInput.value.toLowerCase().trim();
    const status = statusFilter.value;

    const filteredEmployees = employees.filter(employee => {

        const searchableText = [
            employee.employee_id,
            employee.first_name,
            employee.last_name,
            employee.email,
            employee.department,
            employee.designation
        ].join(' ').toLowerCase();

        const matchesSearch = searchableText.includes(search);

        const matchesStatus =
            status === 'all' ||
            employee.account_status === status;

        return matchesSearch && matchesStatus;
    });

    renderEmployees(filteredEmployees);
}

async function loadEmployees() {

    try {

        const response = await fetch('/admin/employees', {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {
                Accept: 'application/json'
            }
        });

        if (response.status === 401) {
            throw new Error('Session expired. Please log in again.');
        }

        if (response.status === 403) {
            throw new Error('You do not have permission to view employees.');
        }

        if (!response.ok) {
            throw new Error('Unable to retrieve employee records.');
        }

        const contentType =
            response.headers.get('content-type') || '';

        if (!contentType.includes('application/json')) {
            throw new Error('Unexpected server response. Please log in again.');
        }

        const data = await response.json();

        if (!Array.isArray(data.employees)) {
            throw new Error('Invalid employee data received.');
        }

        employees = data.employees;

        updateStatistics();
        filterEmployees();

        searchInput.disabled = false;
        statusFilter.disabled = false;

    } catch (error) {

        employees = [];

        tableBody.replaceChildren();
        table.hidden = true;

        statusMessage.classList.add('error');

        statusMessage.textContent =
            error instanceof TypeError
                ? 'Request failed. Check your session and API connection.'
                : error.message;

        searchInput.disabled = true;
        statusFilter.disabled = true;
    }
}

searchInput.disabled = true;
statusFilter.disabled = true;

searchInput.addEventListener('input', filterEmployees);
statusFilter.addEventListener('change', filterEmployees);

loadEmployees();

// Employee Onboarding
const addEmployeeBtn = document.getElementById('add-employee-btn');
const onboardingContainer = document.getElementById('onboarding-container');
const onboardingForm = document.getElementById('employee-onboarding-form');
const cancelOnboardingBtn = document.getElementById('cancel-onboarding-btn');
const createEmployeeBtn = document.getElementById('create-employee-btn');
const provisioningMessage = document.getElementById('provisioning-message');

let provisioningInProgress = false;

function showProvisioningMessage(message, success) {

    provisioningMessage.textContent = message;

    provisioningMessage.className = success
        ? 'provisioning-success'
        : 'provisioning-error';
}


function openOnboardingForm() {

    onboardingContainer.hidden = false;

    addEmployeeBtn.setAttribute('aria-expanded','true');

    provisioningMessage.textContent = '';

    document.getElementById('first-name').focus();
}


function closeOnboardingForm() {

    onboardingForm.reset();

    onboardingContainer.hidden = true;

    addEmployeeBtn.setAttribute('aria-expanded','false');

    addEmployeeBtn.focus();
}

addEmployeeBtn.addEventListener('click',openOnboardingForm);
cancelOnboardingBtn.addEventListener('click',closeOnboardingForm);

//implement CSRF token retrievel on employee onbording
async function getProvisioningCsrfToken() {

    const response = await fetch(
        '/admin/csrf-token',
        {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'error'
        }
    );

    if (response.status === 401) {
        throw new Error('Your session has expired. Please log in again.');
    }

    if (!response.ok) {
        throw new Error('Unable to initialize secure provisioning.');
    }

    const data = await response.json();

    if (typeof data.csrfToken !== 'string' || !/^[a-f0-9]{64}$/.test(data.csrfToken)) {
        throw new Error('Invalid security token received.');
    }
    return data.csrfToken;
}

// implement employee provisioning
async function provisionEmployee(event) {

    event.preventDefault();

    if (provisioningInProgress) {
        return;
    }

    provisioningMessage.textContent = '';

    const formData = new FormData(onboardingForm);

    const employee = {

        first_name: formData.get('first_name').trim(),
        last_name: formData.get('last_name').trim(),
        email: formData.get('email').trim().toLowerCase(),
        department: formData.get('department').trim(),
        designation: formData.get('designation').trim()
    };

    if (Object.values(employee).some(value => value.length === 0)) {
        showProvisioningMessage('All employee fields are required.',false);
        return;
    }

    const corporateEmailPattern = /^[a-z0-9._%+-]+@technova\.example$/;

    if (!corporateEmailPattern.test(employee.email)) {
        showProvisioningMessage('Enter a valid TechNova corporate email.',false);
        return;
    }

    provisioningInProgress = true;
    createEmployeeBtn.disabled = true;
    cancelOnboardingBtn.disabled = true;
    addEmployeeBtn.disabled = true;
    createEmployeeBtn.textContent = 'Creating...';

    let requestSubmitted = false;

    try {
        const csrfToken = await getProvisioningCsrfToken();
        requestSubmitted = true;
        const response = await fetch(
            '/admin/employee',
            {
                method: 'POST',
                credentials: 'same-origin',
                redirect: 'error',
                headers: {
                    'Content-Type': 'application/json',
                    'x-csrf-token': csrfToken
                },

                body: JSON.stringify(employee)
            }
        );

        const contentType = response.headers.get('content-type') || '';

        if (!contentType.includes('application/json')) {
            throw new Error('Unexpected server response. Check the employee directory before retrying.');
        }

        const data = await response.json();

        if (response.status === 401) {
            showProvisioningMessage('Your session has expired. Please log in again.',false);
            return;
        }

        if (response.status === 403) {
            showProvisioningMessage('Request denied. Check your permissions or log in again.',false);
            return;
        }

        if (response.status === 409) {
            showProvisioningMessage('An employee with this email already exists.',false);
            return;
        }

        if (response.status === 400) {
            showProvisioningMessage(data.message || 'Invalid employee information.',false);
            return;
        }

        if (response.status !== 201) {
            showProvisioningMessage('Provisioning could not be confirmed. Check the employee directory before retrying.',false);
            return;
        }

        closeOnboardingForm();
        showProvisioningMessage('Employee provisioned successfully. Account status: Inactive.',true);

        // Refresh the existing employee directory.
        try {
            await loadEmployees();
        } catch (refreshError) {
            showProvisioningMessage('Employee created successfully. Refresh the page to update the directory.',true);
        }
    } catch (error) {
        showProvisioningMessage(
            requestSubmitted
                ? 'Unable to confirm provisioning. Check the employee directory before retrying.'
                : error.message,

            false
        );

    } finally {

        provisioningInProgress = false;
        createEmployeeBtn.disabled = false;
        cancelOnboardingBtn.disabled = false;
        addEmployeeBtn.disabled = false;
        createEmployeeBtn.textContent = 'Create Employee';
    }
}

onboardingForm.addEventListener('submit',provisionEmployee);
