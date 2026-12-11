var url = '/api/';

function loadDepartmentStaffDirectory(departmentCode, containerSelector) {
    var $resourcePersonList = $(containerSelector).find('.resource-person-list');
    var $load = $('<img class="preload mr-3" src="' + url + 'image/loading.gif" alt="Loading...">');
    var $waitMessage = $('<p class="key-person-position">Please wait...</p>');
    $resourcePersonList.empty().append($load, $waitMessage);
    $.ajax({
        url: url + "upload.php?action=departmentEmpList&deptCode=" + departmentCode,
        type: "GET",
        dataType: "json",
        success: function(response) {
            $resourcePersonList.empty();
                    if(departmentCode==9){
                        var EncryptedId = DepartmentData.encryptedIds['030101'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2024/06/VC-Madam.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Eaysmin Ara Lekha, PhD</h5>' +
                            '<h4 class="key-person-position">Professor and Vice Chancellor</h4>' +
                            '<h4 class="key-person-position">Doctor of Literature (Postdoctoral), Ranchi University, India</h4>' +
                            '<h4 class="key-person-position">PhD, Jadavpur University, India</h4>' +
                            '<h4 class="key-person-position">MEd, National University</h4>' +
                            '<h4 class="key-person-position">BEd, National University</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:vc@uttarauniversity.edu.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp;' +
                                'vc@uttarauniversity.edu.bd</a>' +
                            '</h4>' +
                            '<h4 class="email-link mt-2"><i class="fa fa-phone-square"></i>&nbsp; Ext: 1001</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                        $resourcePersonList.append($employeeItem);
                    }
                     if(departmentCode==11){
                        var EncryptedId = DepartmentData.encryptedIds['120202'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2024/06/Treasurer-Maam-1.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Haspia Bashirullah</h5>' +
                            '<h4 class="key-person-position">Professor and Treasurer</h4>' +
                            '<h4 class="key-person-position">Certificate, Christchurch College of Education, New Zealand</h4>' +
                            '<h4 class="key-person-position">MA, Ohio University, USA (Fulbright Scholarship)</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:haspiabashirullah@uttarauniversity.edu.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; ' +
                                'haspiabashirullah@uttarauniversity.edu.bd</a>' +
                            '</h4>' +
                            '<h4 class="email-link mt-2"><i class="fa fa-phone-square"></i>&nbsp; Ext: 1201</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                        $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==4){
                        var EncryptedId = DepartmentData.encryptedIds['030100'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2024/06/Founder-Sir.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">M Azizur Rahman</h5>' +
                            '<h4 class="key-person-position">Professor and Founder</h4>' +
                            '<h4 class="key-person-position">PhD, Vanderbilt University, USA</h4>' +
                            '<h4 class="key-person-position">MA, Vanderbilt University, USA</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:chairman@uttarauniversity.edu.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; ' +
                                ' chairman@uttarauniversity.edu.bd</a>' +
                            '</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                        $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==4){
                        var EncryptedId = DepartmentData.encryptedIds['250062'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2025/02/Syed_Alamgir.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Syed Alamgir</h5>' +
                            '<h4 class="key-person-position">Professor of Practice, School of Business Administration</h4>' +
                            '<h4 class="key-person-position">MBA, Dhaka University</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:syedalamgir51@gmail.com" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; ' +
                                'syedalamgir51@gmail.com</a>' +
                            '</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                        $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==4){
                        var EncryptedId = DepartmentData.encryptedIds['260110'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2026/07/Professor_Dr_Muhammad_Moshfique_Uddin.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Muhammad Moshfique Uddin</h5>' +
                            '<h4 class="key-person-position">Visiting Professor</h4>' +
                            '<h4 class="key-person-position">PhD, Leeds Beckett University, United Kingdom</h4>' +
                            '<h4 class="key-person-position">MCom, Dhaka University</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:moshfique@uttara.ac.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; ' +
                                'moshfique@uttara.ac.bd</a>' +
                            '</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                        $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==54){
                        var EncryptedId = DepartmentData.encryptedIds['213174'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2024/08/46.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Md Abu Zahid Hasan</h5>' +
                            '<h4 class="key-person-position">Psychological Counselor</h4>' +
                            '<h4 class="key-person-position">Diploma, Indian Council for Professional Education Mission</h4>' +
                            '<h4 class="key-person-position">MSc, Dhaka University</h4>' +
                            '<a href="/employee-details/?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>'  +
                            '</div>' +
                            '</div>' +
                            '</div>');
                            $resourcePersonList.append($employeeItem);
                    }
                    //  if(departmentCode==5){
                    //     var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                    //         '<div class="media">' + 
                    //          '<img class="mr-3" src="/wp-content/uploads/2025/08/Professor_Dr_Parveen_Akther_Jemy.png" alt="Employee Image">' +
                    //         '<div class="media-body mt-4">' +
                    //         '<h5 class="mt-0 key-person-title">Professor Dr. Parveen Akther Jemy</h5>' +
                    //         '<h4 class="key-person-position">Advisor</h4>' +
                    //         '<h4 class="key-person-position">PhD, Dhaka University</h4>' +
                    //         '<h4 class="key-person-position">MA, Dhaka University</h4>' +
                    //         '<h4 class="key-person-position mt-2">'+
                    //         '<a href="mailto:parveen@uttara.ac.bd" class="email-link">' +
                    //         '<i class="fa fa-envelope"></i>&nbsp; ' +
                    //              'parveen@uttara.ac.bd</a>' +
                    //         '</h4>' +
                    //         '<a href="/employee-details?empid=250074" class="employee-details-link">View Profile</a>' +
                    //         '</div>' +
                    //         '</div>' +
                    //         '</div>');
                    //         $resourcePersonList.append($employeeItem);
                    // }
                    if(departmentCode==43){
                        var EncryptedId = DepartmentData.encryptedIds['180887'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                                '<img class="mr-3" src="/wp-content/uploads/2024/08/Roushan-Habib.png" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                '<h5 class="mt-0 key-person-title">Roushan Habib</h5>' +
                                '<h4 class="key-person-position">Project Director</h4>' +
                                '<h4 class="key-person-position">BSc, Bangladesh University of Engineering and Technology</h4>' +
                                '<h4 class="key-person-position mt-2">'+
                                    '<a href="mailto:roushanhabib@uttarauniversity.edu.bd" class="email-link">' +
                                    '<i class="fa fa-envelope"></i>&nbsp; ' +
                                    'roushanhabib@uttarauniversity.edu.bd</a>' +
                                '</h4>' +
                                '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                            $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==32){
                        var EncryptedId = DepartmentData.encryptedIds['240095'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                             '<img class="mr-3" src="/wp-content/uploads/2025/01/Dr-Sahida-Akter.png" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                                '<h5 class="mt-0 key-person-title">Sahida Akter</h5>' +
                                '<h4 class="key-person-position">Advisor</h4>' +
                                '<h4 class="key-person-position">PHD, Asian Institute of Technology (AIT), Thailand</h4>' +
                                '<h4 class="key-person-position">MSc, Asian Institute of Technology (AIT), Thailand</h4>' +
                                '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:sahida.akter@uttarauniversity.edu.bd" class="email-link">' +
                                    '<i class="fa fa-envelope"></i>&nbsp; ' +
                                        'sahida.akter@uttarauniversity.edu.bd</a>' +
                                '</h4>' +
                                '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>');
                            $resourcePersonList.append($employeeItem);
                    }
                    if (departmentCode == 26) {
                        var EncryptedId = DepartmentData.encryptedIds['030100'];
                        var $employeeItem = $(
                            '<div class="col-md-12 col-lg-6">' +
                                '<div class="media">' + 
                                    '<img class="mr-3" src="/wp-content/uploads/2024/06/Founder-Sir.png" alt="Employee Image">' +
                                    '<div class="media-body mt-4">' +
                                        '<h5 class="mt-0 key-person-title">M Azizur Rahman</h5>' +
                                        '<h4 class="key-person-position">Professor and Founder</h4>' +
                                        '<h4 class="key-person-position">PhD, Vanderbilt University, USA</h4>' +
                                        '<h4 class="key-person-position">MA, Vanderbilt University, USA</h4>' +
                                        '<h4 class="key-person-position mt-2">'+
                                        '<a href="mailto:chairman@uttarauniversity.edu.bd" class="email-link">' +
                                            '<i class="fa fa-envelope"></i>&nbsp; ' +
                                             'chairman@uttarauniversity.edu.bd</a>' +
                                        '</h4>' +
                                        '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                                    '</div>' +
                                '</div>' +
                            '</div>' +
                            '<div class="col-md-12 col-lg-6"></div>'
                        );
                        $resourcePersonList.append($employeeItem);
                    }
                    if(departmentCode==53){
                        var EncryptedId = DepartmentData.encryptedIds['260246'];
                        var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' + 
                            '<img class="mr-3" src="/wp-content/uploads/2026/08/Dr_Nasiruddin.jpg" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">Khondoker Nasiruddin</h5>' +
                            '<h4 class="key-person-position">Chief Advisor</h4>' +
                            '<h4 class="key-person-position">PhD, University of London</h4>' +
                            '<h4 class="key-person-position">Postdoc (Genetic Engineering), International Centre for Genetic Engineering and Biotechnology (ICGEB)</h4>' +
                            '<h4 class="key-person-position mt-2">'+
                                '<a href="mailto:nasiruddin@uttarauniversity.edu.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; ' +
                                    'nasiruddin@uttarauniversity.edu.bd</a>' +
                            '</h4>' +
                            '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>'  +
                            '</div>' +
                            '</div>' +
                            '</div>');
                            $resourcePersonList.append($employeeItem);
                    }
                   for (var i = 0; i < response.data.length; i++) {
                        if (response.data[i].EmpID === '120046' || response.data[i].EmpID === '250069' || response.data[i].EmpID === '170604') {
                                continue; 
                            }
                        var employeeItemHTML = 
                            '<div class="col-md-12 col-lg-6">' +
                            '<div class="media">' +
                            '<img class="mr-3" src="' + response.data[i].EmpIMG + '" alt="Employee Image">' +
                            '<div class="media-body mt-4">' +
                            '<h5 class="mt-0 key-person-title">' + response.data[i].EmpName + '</h5>' ;
                        employeeItemHTML +=
                            '<h4 class="key-person-position">' + response.data[i].Designation + '</h4>';
                        if (departmentCode === 31 && response.data[i].EmpID === '240001') {
                            employeeItemHTML += '<h4 class="key-person-position">Department of Civil Engineering</h4>';
                        }
                        if (departmentCode === 31 && response.data[i].EmpID === '190910') {
                            employeeItemHTML += '<h4 class="key-person-position">Department of English</h4>';
                        }
                        if (departmentCode === 31 && response.data[i].EmpID === '150122') {
                            employeeItemHTML += '<h4 class="key-person-position">Department of Physics</h4>';
                        }
                        if (departmentCode === 31 && response.data[i].EmpID === '223226') {
                            employeeItemHTML += '<h4 class="key-person-position">Department of Business Administration</h4>';
                        }
                        if (departmentCode === 31 && response.data[i].EmpID === '203050') {
                            employeeItemHTML += '<h4 class="key-person-position">Department of Textile Engineering</h4>';
                        }
                        if (response.data[i].EmpID === '100453') {
                            employeeItemHTML += '<h4 class="key-person-position">Advisor, Uttara University</h4>';
                        }
                        if (response.data[i].EmpID === '240194') {
                            employeeItemHTML += '<h4 class="key-person-position">PGF (OELP), University of Oxford</h4>';
                            employeeItemHTML += '<h4 class="key-person-position">LLM, North South University</h4>';
                        }
                        if (response.data[i].EmpID === '130357') {
                            employeeItemHTML += '<h4 class="key-person-position">PhD (English Literature), Islamic University, Kushtia</h4>';
                            employeeItemHTML += '<h4 class="key-person-position">MA (Master\'s), Islamic University</h4>';
                        }else {
                            employeeItemHTML +=
                                '<h4 class="key-person-position">' + response.data[i].Institute1 + '</h4>' +
                                '<h4 class="key-person-position">' + response.data[i].Institute2 + '</h4>';
                        }
                        if (response.data[i].email && response.data[i].email.trim() !== '') {
                               employeeItemHTML += '<h4 class="key-person-position">' + '<a href="mailto:' + response.data[i].email + '" class="email-link">' + '<i class="fa fa-envelope"></i>&nbsp; ' + response.data[i].email + '</a></h4>';
                            }
                        if (response.data[i].office_ext && response.data[i].office_ext.trim() !== '') {
                            employeeItemHTML += '<h4 class="email-link mt-2">' + '<i class="fa fa-phone-square"></i>&nbsp;  Ext: ' + response.data[i].office_ext + '</h4>';
                        }
                        employeeItemHTML +=
                            '<a href="/employee-details?empid=' + response.data[i].EncryptedID + '" class="employee-details-link">View Profile</a>' +
                            '</div>' +
                            '</div>' +
                            '</div>';
                        var $employeeItem = $(employeeItemHTML);
                        $resourcePersonList.append($employeeItem);
                        if (departmentCode === 25 && response.data[i].EmpID === '030101') {
                            var emptyColumnHTML = '<div class="col-md-12 col-lg-6"><div class="media" style="box-shadow: none; border-bottom: 0;"></div></div>';
                            $resourcePersonList.append(emptyColumnHTML);
                        }
                        if (departmentCode === 25 && response.data[i].Designation === 'Assistant Personal Secretary (APS)') {
                            var EncryptedId = DepartmentData.encryptedIds['193022'];
                            var $nazninItem = $('<div class="col-md-12 col-lg-6">' +
                                '<div class="media">' +
                                '<img class="mr-3" src="/wp-content/uploads/2026/03/Naznin_Jahan.png" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                '<h5 class="mt-0 key-person-title">Naznin Jahan</h5>' +
                                '<h4 class="key-person-position">Assistant Professor and Coordination Officer</h4>' +
                                '<h4 class="key-person-position">MA, Dhaka University</h4>' +
                                '<h4 class="key-person-position">BA, Dhaka University</h4>' +
                                '<h4 class="key-person-position">' +
                                '<a href="mailto:nazninjahan@uttarauniversity.edu.bd" class="email-link">' +
                                '<i class="fa fa-envelope"></i>&nbsp; nazninjahan@uttarauniversity.edu.bd</a></h4>' +
                                '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>' +
                                '</div>' +
                                '</div>' +
                                '</div>');

                            $resourcePersonList.append($nazninItem);
                        }
                        if(departmentCode==53 && response.data[i].Designation === 'Research Officer'){
                            var EncryptedId = DepartmentData.encryptedIds['260290'];
                            var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                                '<div class="media">' + 
                                '<img class="mr-3" src="/wp-content/uploads/2026/11/Mahir-Azmal.png" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                '<h5 class="mt-0 key-person-title">Mahir Azmal</h5>' +
                                '<h4 class="key-person-position">Junior Research Officer</h4>' +
                                '<h4 class="key-person-position">MSc, Shahjalal University of Science & Technology, Sylhet</h4>' +
                                '<h4 class="key-person-position">BSc, Shahjalal University of Science & Technology, Sylhet</h4>' +
                                '<h4 class="key-person-position mt-2">'+
                                    '<a href="mailto:azmal.m@uttarauniversity.edu.bd" class="email-link">' +
                                    '<i class="fa fa-envelope"></i>&nbsp; ' +
                                        'azmal.m@uttarauniversity.edu.bd</a>' +
                                '</h4>' +
                                '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>'  +
                                '</div>' +
                                '</div>' +
                                '</div>');
                                $resourcePersonList.append($employeeItem);
                        }
                        if(departmentCode==53 && response.data[i].Designation === 'Research Officer'){
                            var EncryptedId = DepartmentData.encryptedIds['260299'];
                            var $employeeItem = $('<div class="col-md-12 col-lg-6">' +
                                '<div class="media">' + 
                                '<img class="mr-3" src="/wp-content/uploads/2026/11/Md.-Naimul-Haque-Shohan.png" alt="Employee Image">' +
                                '<div class="media-body mt-4">' +
                                '<h5 class="mt-0 key-person-title">Md Naimul Haque Shohan</h5>' +
                                '<h4 class="key-person-position">Junior Research Officer</h4>' +
                                '<h4 class="key-person-position mt-2">'+
                                    '<a href="mailto:naimul@uttarauniversity.edu.bd" class="email-link">' +
                                    '<i class="fa fa-envelope"></i>&nbsp; ' +
                                        'naimul@uttarauniversity.edu.bd</a>' +
                                '</h4>' +
                                '<a href="/employee-details?empid=' + EncryptedId + '" class="employee-details-link">View Profile</a>'  +
                                '</div>' +
                                '</div>' +
                                '</div>');
                                $resourcePersonList.append($employeeItem);
                        }
                        if (departmentCode === 21 && response.data[i].EmpID === '240022') {
                                var emptyColumnHTML = '<div class="col-md-12 col-lg-6"><div class="media" style="box-shadow: none; border-bottom: 0;"></div></div>';
                                $resourcePersonList.append(emptyColumnHTML);
                            }
                        if (departmentCode === 24 && response.data[i].EmpID === '120202') {
                                var emptyColumnHTML = '<div class="col-md-12 col-lg-6"><div class="media" style="box-shadow: none; border-bottom: 0;"></div></div>';
                                $resourcePersonList.append(emptyColumnHTML);
                            }
                        }

                    $(this).prop('data-loaded', 'true');
                    $(this).attr('data-loaded', 'true');

                }
            });
        }
jQuery(document).ready(function ($) {
    $(".api-button").not("[data-type='school']").click(function () {
        if ($(this).attr('data-loaded') === 'false') {
            var departmentCode = $(this).data('code');
            var containerSelector = $(this).data('target');
            loadDepartmentStaffDirectory(departmentCode, containerSelector, $(this));
        }
    });

    // Standalone page behavior for department
    if ($(".api-button").not("[data-type='school']").length === 0 && $(".faculty-section").not("[data-type='school']").length > 0) {
        $(".faculty-section").not("[data-type='school']").each(function () {
            var departmentCode = $(this).data("code");
            loadDepartmentStaffDirectory(departmentCode, this, null);
        });
    }
});