
var url = '/api/';

function loadEmployeeNameDirectory(empNameCode, containerSelector, $button, designationKeyword, departmentCode) 
{
    var $resourcePersonList = $(containerSelector).find('.resource-person-list');
    var $load = $('<img class="preload mr-3" src="' + url + 'image/loading.gif" alt="Loading...">');
    var $waitMessage = $('<p class="key-person-position">Please wait...</p>');

    $resourcePersonList.empty().append($load, $waitMessage);
    $.ajax({
        url: url + 'upload-search.php',
        type: 'GET',
        data: {
            action: 'searchEmpList', empNameCode: empNameCode || '', designationKeyword: designationKeyword || ''
        },
        dataType: 'json',
        success: function(response) {
            $resourcePersonList.empty();
            var hasResult = false;
            var staticFacultyList = [
                {
                    departmentCode: 9,
                    name: 'Eaysmin Ara Lekha, PhD',
                    designation: 'Professor and Vice Chancellor',
                    keywords: ['Eaysmin', 'Ara Lekha', 'Vice Chancellor', 'Professor'],
                    encryptedId: '030101',
                    image: '/wp-content/uploads/2024/06/VC-Madam.png',
                    html: `
                        <h4 class="key-person-position">Doctor of Literature (Postdoctoral), Ranchi University, India</h4>
                        <h4 class="key-person-position">PhD, Jadavpur University, India</h4>
                        <h4 class="key-person-position">MEd, National University</h4>
                        <h4 class="key-person-position">BEd, National University</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:vc@uttarauniversity.edu.bd" class="email-link"><i class="fa fa-envelope"></i>&nbsp;vc@uttarauniversity.edu.bd</a></h4>
                        <h4 class="email-link mt-2"><i class="fa fa-phone-square"></i>&nbsp; Ext: 1001</h4>
                    `
                },
                {
                    departmentCode: 11,
                    name: 'Haspia Bashirullah',
                    designation: 'Professor and Treasurer',
                    keywords: ['Haspia', 'Bashirullah', 'Treasurer', 'Professor'],
                    encryptedId: '120202',
                    image: '/wp-content/uploads/2024/06/Treasurer-Maam-1.png',
                    html: `
                        <h4 class="key-person-position">Certificate, Christchurch College of Education, New Zealand</h4>
                        <h4 class="key-person-position">MA, Ohio University, USA (Fulbright Scholarship)</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:haspiabashirullah@uttarauniversity.edu.bd" class="email-link"><i class="fa fa-envelope"></i>&nbsp;haspiabashirullah@uttarauniversity.edu.bd</a></h4>
                        <h4 class="email-link mt-2"><i class="fa fa-phone-square"></i>&nbsp; Ext: 1201</h4>
                    `
                },
                {
                    departmentCode: 4,
                    name: 'M Azizur Rahman',
                    designation: 'Professor and Founder',
                    keywords: ['Azizur Rahman', 'Founder', 'Professor'],
                    encryptedId: '030100',
                    image: '/wp-content/uploads/2024/06/Founder-Sir.png',
                    html: `
                        <h4 class="key-person-position">PhD, Vanderbilt University, USA</h4>
                        <h4 class="key-person-position">MA, Vanderbilt University, USA</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:chairman@uttarauniversity.edu.bd" class="email-link"><i class="fa fa-envelope"></i>&nbsp;chairman@uttarauniversity.edu.bd</a></h4>
                    `
                },
                {
                    departmentCode: 4,
                    name: 'Syed Alamgir',
                    designation: 'Professor of Practice, School of Business Administration',
                    keywords: ['Syed Alamgir', 'Professor of Practice'],
                    encryptedId: '250062',
                    image: '/wp-content/uploads/2025/02/Syed_Alamgir.png',
                    html: `
                        <h4 class="key-person-position">MBA, Dhaka University</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:syedalamgir51@gmail.com" class="email-link"><i class="fa fa-envelope"></i>&nbsp;syedalamgir51@gmail.com</a></h4>
                    `
                },
                {
                    departmentCode: 4,
                    name: 'Muhammad Moshfique Uddin',
                    designation: 'Visiting Professor',
                    keywords: ['Moshfique Uddin', 'Visiting Professor'],
                    encryptedId: '260110',
                    image: '/wp-content/uploads/2026/07/Professor_Dr_Muhammad_Moshfique_Uddin.png',
                    html: `
                        <h4 class="key-person-position">PhD, Leeds Beckett University, United Kingdom</h4>
                        <h4 class="key-person-position">MCom, Dhaka University</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:moshfique@uttara.ac.bd" class="email-link"><i class="fa fa-envelope"></i>&nbsp;moshfique@uttara.ac.bd</a></h4>
                    `
                },
                {
                    departmentCode: 53,
                    name: 'Khondoker Nasiruddin',
                    designation: 'Chief Advisor',
                    keywords: ['Khondoker Nasiruddin', 'Nasiruddin', 'Chief Advisor'],
                    encryptedId: '260246',
                    image: '/wp-content/uploads/2026/08/Dr_Nasiruddin.jpg',
                    html: `
                        <h4 class="key-person-position">PhD, University of London</h4>
                        <h4 class="key-person-position">Postdoc (Genetic Engineering), International Centre for Genetic Engineering and Biotechnology (ICGEB)</h4>
                        <h4 class="key-person-position mt-2"><a href="mailto:nasiruddin@uttarauniversity.edu.bd" class="email-link"><i class="fa fa-envelope"></i>&nbsp;nasiruddin@uttarauniversity.edu.bd</a></h4>
                    `
                }
            ];
            var searchName = (empNameCode || '').trim().toLowerCase();
            var searchDesignation = (designationKeyword || '').trim().toLowerCase();

            staticFacultyList.forEach(function(employee) {

                var nameMatch = searchName !== '' &&
                    (
                        employee.name.toLowerCase().includes(searchName) ||
                        employee.keywords.some(function(keyword) {
                            return keyword.toLowerCase().includes(searchName);
                        })
                    );
                var designationMatch = searchDesignation !== '' && employee.designation.toLowerCase().includes(searchDesignation);
                if (nameMatch || designationMatch) {

                    var encryptedId = DepartmentData.encryptedIds[employee.encryptedId];

                    var employeeHTML =
                        '<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' +
                                '<img class="mr-3" src="' + employee.image + '" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                    '<h5 class="mt-0 key-person-title">' + employee.name + '</h5>' +
                                    '<h4 class="key-person-position">' + employee.designation + '</h4>' +
                                    employee.html +
                                    '<a href="/employee-details/?empid=' +
                                        encryptedId +
                                    '" class="employee-details-link">View Profile</a>' +
                                '</div>' +
                            '</div>' +
                        '</div>';

                    $resourcePersonList.append(employeeHTML);
                    hasResult = true;
                }
            });
            if (response.data && response.data.length > 0) {
                response.data.forEach(function(employee) {
                    var employeeItemHTML =
                        '<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' +
                                '<img class="mr-3" src="' + (employee.EmpIMG || url + 'image/no-image.jpg') + '" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                    '<h5 class="mt-0 key-person-title">' + (employee.EmpName || '') + '</h5>' +
                                    '<h4 class="key-person-position">' + (employee.Designation || '') + '</h4>' +
                                    '<h4 class="key-person-position">' + (employee.Institute1 || '') + '</h4>' +
                                    '<h4 class="key-person-position">' + (employee.Institute2 || '') + '</h4>';

                    if (employee.email && employee.email.trim() !== '') {
                        employeeItemHTML +=
                            '<h4 class="key-person-position">' +
                                '<a href="mailto:' + employee.email + '" class="email-link">' +
                                    '<i class="fa fa-envelope"></i>&nbsp; ' + employee.email +
                                '</a>' +
                            '</h4>';
                    }

                    if (employee.office_ext && String(employee.office_ext).trim() !== '') {
                        employeeItemHTML +=
                            '<h4 class="email-link mt-2">' +
                                '<i class="fa fa-phone-square"></i>&nbsp; Ext: ' + employee.office_ext +
                            '</h4>';
                    }
                    employeeItemHTML +=
                                '<a href="' + employee.detail_url + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                        '</div>' +
                    '</div>';

                    $resourcePersonList.append(employeeItemHTML);
                    hasResult = true;
                });
            }
            if (!hasResult) {

                var noResultMessage = getNoEmployeeMessage($resourcePersonList);
                $resourcePersonList.append(
                    '<div class="col-12">' +
                        '<div class="employee-search-heading">' +
                            '<h3 class="text-left mt-3">' +
                                $('<div>').text(noResultMessage).html() +
                            '</h3>' +
                        '</div>' +
                    '</div>'
                );
            }
            if ($button) {
                $button.attr('data-loaded', 'true');
            }
        },
        error: function(xhr) {
            console.log('Employee search error:', xhr.responseText);

            $resourcePersonList.empty().append(
                '<div class="col-12"><p>Error loading faculty.</p></div>'
            );

            if ($button) {
                $button.attr('data-loaded', 'false');
            }
        }
    });
}
