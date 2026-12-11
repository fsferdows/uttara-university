var url = '/api/';

function loadSchoolStaffDirectory(schoolCode, containerSelector, $button) {
    var $resourcePersonList = $(containerSelector).find('.resource-person-list');
    var $load = $('<img class="preload mr-3" src="' + url + 'image/loading.gif" alt="Loading...">');
    var $waitMessage = $('<p class="key-person-position">Please wait...</p>');
    $resourcePersonList.empty().append($load, $waitMessage);

    $.ajax({
        url: url + "upload-school.php?action=schoolEmpList&schoolCode=" + schoolCode,
        type: "GET",
        dataType: "json",
        success: function(response) {
            $resourcePersonList.empty();
            if (response.data && response.data.length > 0) {
                for (var i = 0; i < response.data.length; i++) {
                    var employeeItemHTML =
                        '<div class="col-md-12 col-lg-6">' +
                        '<div class="media">' +
                        '<img class="mr-3" src="' + response.data[i].EmpIMG + '" alt="Employee Image">' +
                        '<div class="media-body mt-4">' +
                        '<h5 class="mt-0 key-person-title">' + response.data[i].EmpName + '</h5>' +
                        '<h4 class="key-person-position">' + response.data[i].Designation + '</h4>' +
                        '<h4 class="key-person-position">' + response.data[i].Institute1 + '</h4>' +
                        '<h4 class="key-person-position">' + response.data[i].Institute2 + '</h4>' ;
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
                }
            } else {
                $resourcePersonList.append('<div class="col-12"><p>No staff found.</p></div>');
            }
            if ($button) {
                $button.attr('data-loaded', 'true');
            }
        },
        error: function() {
            $resourcePersonList.empty().append('<div class="col-12"><p>Error loading staff.</p></div>');
            if ($button) {
                $button.attr('data-loaded', 'false');
            }
        }
    });
}

jQuery(document).ready(function ($) {
    // Only handle school buttons
    $(".api-button[data-type='school']").click(function () {
        console.log('School script running');
        if ($(this).attr('data-loaded') === 'false') {
            var schoolCode = $(this).data('code');
            var containerSelector = $(this).data('target');
            loadSchoolStaffDirectory(schoolCode, containerSelector, $(this));
        }
    });

    // Standalone page behavior for school
    if ($(".api-button[data-type='school']").length === 0 && $(".faculty-section[data-type='school']").length > 0) {
        $(".faculty-section[data-type='school']").each(function () {
            var schoolCode = $(this).data("code");
            loadSchoolStaffDirectory(schoolCode, this, null);
        });
    }

    // If the school tab is active on page load, trigger load
    var $activeSchoolTab = $('.api-button[data-type="school"][aria-selected="true"]');
    if ($activeSchoolTab.length && $activeSchoolTab.attr('data-loaded') === 'false') {
        var schoolCode = $activeSchoolTab.data('code');
        var containerSelector = $activeSchoolTab.data('target');
        loadSchoolStaffDirectory(schoolCode, containerSelector, $activeSchoolTab);
    }
});
