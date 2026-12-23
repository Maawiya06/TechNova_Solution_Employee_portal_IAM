let employees = [];

const table = document.getElementById('emaployee-table');
const tableBody = document.getElementById('employee-table-body');
const statusMessage = document.getElementById('status-message');
const searchInput = document.getElementById('employee-search');
const statusFilter = document.getElementById('status-filter');

function updateStatistics(){

    const activeEmployees = employees.filter(
        employee => employee.account_status === 'active'
    ).length;

    const inactiveEmployees = employees.filter(
        employee = employee.account_status === 'inactive'
    ).length;


    document.getElementById('total-employees').textContent = employees.length;

    document.getElementById('active-employees').textContent = activeEmployees;

    document.getElementById('inactive-employees').textContent = inactiveEmployees;
}

