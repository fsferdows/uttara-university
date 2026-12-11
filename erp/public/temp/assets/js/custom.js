function get_designation_and_department(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/designation/and/department/by/type',
            dataType: 'json',
            data: {
                'emp_type_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#designation_option').html('');
                    $('#designation_option').html('<option value="">-- Select --</option>');
                    $.each(obj.designation_list, function (key, Event) {
                        $('#designation_option').append($('<option>', {
                            value: Event.id,
                            text: Event.title
                        }));
                    });

                    $('#department_option').html('');
                    $('#department_option').html('<option value="">-- Select --</option>');
                    $.each(obj.department_list, function (key, Event) {
                        $('#department_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_rank(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/type/wise/rank',
            dataType: 'json',
            data: {
                'type_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#rank_option').html('');
                    $('#rank_option').html('<option value="">-- Select --</option>');
                    $.each(obj.rank_list, function (key, Event) {
                        $('#rank_option').append($('<option>', {
                            value: Event.id,
                            text: Event.title
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}
/* program wise batch */
function get_batch(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/batch',
            dataType: 'json',
            data: {
                'program_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#batch_option').html('');
                    $('#batch_option').html('<option value="">-- Select --</option>');
                    $.each(obj.batch_list, function (key, Event) {
                        $('#batch_option').append($('<option>', {
                            value: Event.id,
                            text: 'Batch ' + Event.name + ' (' + (Event.semester_id == '1' ? 'Spring ' : (Event.semester_id == '2' ? 'Summer ' : 'Fall ')) + Event.academic_year + ')'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_to_batch(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/batch',
            dataType: 'json',
            data: {
                'program_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#to_batch_option').html('');
                    $('#to_batch_option').html('<option value="">-- Select --</option>');
                    $.each(obj.batch_list, function (key, Event) {
                        $('#to_batch_option').append($('<option>', {
                            value: Event.id,
                            text: 'Batch ' + Event.name + ' (' + (Event.semester_id == '1' ? 'Spring ' : (Event.semester_id == '2' ? 'Summer ' : 'Fall ')) + Event.academic_year + ')'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}
/* program wise batch for admission */
function get_batch_for_admission(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/batch/admission',
            dataType: 'json',
            data: {
                'program_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#batch_option').html('');
                    $('#batch_option').html('<option value="">-- Select --</option>');
                    $.each(obj.batch_list, function (key, Event) {
                        $('#batch_option').append($('<option>', {
                            value: Event.id,
                            text: 'Batch ' + Event.name + ' (' + (Event.semester_id == '1' ? 'Spring ' : (Event.semester_id == '2' ? 'Summer ' : 'Fall ')) + Event.academic_year + ')'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

/* batch wise admission end date */
function get_admission_end_date(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/batch/wise/admission/end/date',
            dataType: 'json',
            data: {
                'batch_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {
                    $("#end_date_alert").html(obj.end_date);
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

/* get course wise offered section */
function get_course_wise_section(id) {
    if (id !== '') {
        var program_id = $("#program_id").val();
        var batch_id = $("#batch_id").val();
        var semester_id = $("#sem_id").val();
        var academic_year = $("#ac_year").val();
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/course/wise/section',
            dataType: 'json',
            data: {
                'program_id': program_id,
                'semester_id': semester_id,
                'academic_year': academic_year,
                'batch_id': batch_id,
                'course_id': id,
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#section_option').html('');
                    $('#section_option').html('<option value="">-- Select --</option>');
                    $.each(obj.section_list, function (key, Event) {
                        $('#section_option').append($('<option>', {
                            value: Event.id,
                            text: Event.section_name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

/* get course wise offered section for new routine */
function get_course_wise_section_for_new_routine(id) {
    if (id !== '') {
        var program_id = $("#program_option").val();
        var batch_id = $("#batch_option").val();
        var semester_id = $("#semester_id").val();
        var academic_year = $("#academic_year").val();
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/new/routine/course/wise/section',
            dataType: 'json',
            data: {
                'program_id': program_id,
                'semester_id': semester_id,
                'academic_year': academic_year,
                'batch_id': batch_id,
                'course_id': id,
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#section_option').html('');
                    $('#section_option').html('<option value="">-- Select --</option>');
                    $.each(obj.section_list, function (key, Event) {
                        $('#section_option').append($('<option>', {
                            value: Event.id,
                            text: Event.section_name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_program(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/department/wise/program',
            dataType: 'json',
            data: {
                'department_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#program_option').html('');
                    $('#program_option').html('<option value="">-- Select --</option>');
                    $.each(obj.program_list, function (key, Event) {
                        $('#program_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name
                        }));
                    });
                    $('#batch_option').html('');
                    $('#batch_option').html('<option value="">-- Select --</option>');
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_without_semester_batch(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/without/semester/batch',
            dataType: 'json',
            data: {
                'program_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#batch_option').html('');
                    $('#batch_option').html('<option value="">-- Select --</option>');
                    $.each(obj.batch_list, function (key, Event) {
                        $('#batch_option').append($('<option>', {
                            value: Event.id,
                            text: 'Batch ' + Event.name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_district(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/division/wise/district',
            dataType: 'json',
            data: {
                'division_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#district_option').html('');
                    $('#district_option').html('<option value="">-- Select --</option>');
                    $.each(obj.district_list, function (key, Event) {
                        $('#district_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_thana(id) {

    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/district/wise/thana',
            dataType: 'json',
            data: {
                'district_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#thana_option').html('');
                    $('#thana_option').html('<option value="">-- Select --</option>');
                    $.each(obj.thana_list, function (key, Event) {
                        $('#thana_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_batch_no(pid) {

    if (pid !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/new/batch',
            dataType: 'json',
            data: {
                'program_id': pid
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {
                    console.log('ok');
                    $('#last_batch_no').val(obj.last_batch_no);
                    $('#previous_batch_no').show();
                    $('#previous_batch_no').html('[last batch no ' + (obj.last_batch_no - 1) + ']');
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_program_wise_course_and_batch(pid) {

    if (pid !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/program/wise/course/and/batch',
            dataType: 'json',
            data: {
                'program_id': pid
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#course_option').html('');
                    $('#course_option').html('<option value="">-- Select --</option>');
                    $.each(obj.course_list, function (key, Event) {
                        $('#course_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name + ' (' + Event.code + ') [' + Event.credit + '] Credit'
                        }));
                    });

                    $('#batch_option').html('');
                    $('#batch_option').html('<option value="">-- Select --</option>');
                    $.each(obj.batch_list, function (key, Event) {
                        $('#batch_option').append($('<option>', {
                            value: Event.id,
                            text: 'Batch ' + Event.name + ' (' + (Event.semester_id == '1' ? 'Spring ' : (Event.semester_id == '2' ? 'Summer ' : 'Fall ')) + Event.academic_year + ')'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function get_offered_course(sid, pid, bid, ac_year) {

    if (pid !== '', sid !== '', bid !== '', ac_year !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/offered/course',
            dataType: 'json',
            data: {
                'semester_id': sid,
                'program_id': pid,
                'batch_id': bid,
                'academic_year': ac_year
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#course_option').html('');
                    $('#course_option').html('<option value="">-- Select --</option>');
                    $.each(obj.course_list, function (key, Event) {
                        $('#course_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name + ' [' + Event.code + ']'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}
/* get location wise room */
function get_location_wise_room(id) {
    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/location/wise/room',
            dataType: 'json',
            data: {
                'building_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {

                    $('#room_option').html('');
                    $('#room_option').html('<option value="">-- Select --</option>');
                    $.each(obj.room_list, function (key, Event) {
                        $('#room_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

/* get section wise enrolled student */
function get_section_wise_enrolled_student(id) {
    if (id !== '') {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/section/wise/enrolled/student',
            dataType: 'json',
            data: {
                'section_id': id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {
                    console.log(response);
                    var std_data = "";
                    $.each(obj.student_list, function (key, Event) {
                        std_data += '<tr>';
                        std_data += '<td><input type="checkbox" class="form-input" name="student_id[]" value="' + Event.student_id + '" /></td>';
                        std_data += '<td>' + (key + 1) + '</td>';
                        std_data += '<td>' + Event.student_id + '</td>';
                        std_data += '<td>' + Event.first_name + ' ' + Event.last_name + '</td>';
                        std_data += '<td>' + Event.batch_no + '</td>';
                        std_data += '</tr>';
                    });
                    $("#std_data").html(std_data);
                    $("#from_section_student_list").show();
                    $("#section_merge_notification").show();
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

function adjust_payment(student_id, received_amount, transaction_id) {
    var student_id = student_id;
    var received_amount = received_amount;
    var transaction_id = transaction_id;
    console.log(transaction_id);
    if (student_id !== "") {
        $("#set_student_id").val(student_id);
        $("#set_received_amount").val(received_amount);
        $("#set_transaction_id").val(transaction_id);
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'GET',
            url: '/load/student/dues',
            dataType: 'json',
            data: {
                'sid': student_id
            },
            success: function (response) {
                var obj = response;
                if (obj.output == "success") {
                    console.log(obj);
                    var dues_data = "";
                    $.each(obj.dues_history, function (key, Event) {
                        dues_data += '<tr>';
                        dues_data += '<td>' + Event.semester + '</td>';
                        dues_data += '<td>' + Event.monthly_payable + '</td>';
                        dues_data += '<td>' + Event.dues_amount + '</td>';
                        dues_data += '</tr>';
                    });
                    $("#semester_dues_div").show();
                    $("#dues_data").html(dues_data);
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }
}

// load post office

function get_post_office({ district_id, thana_id }){

    if (district_id || thana_id) {
        $.ajaxSetup({
            headers: {
                'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content')
            }
        });
        $.ajax({
            type: 'POST',
            url: '/load/thana/wise/post-office',
            dataType: 'json',
            data: {
                'district_id': district_id,
                'thana_id': thana_id
            },
            success: function (response) {
                var obj = response;
                
                if (obj.output == "success") {

                    $('#post_office_option').html('');
                    $('#post_office_option').html('<option value="">-- Select --</option>');
                    $.each(obj.post_office_list, function (key, Event) {
                        
                        $('#post_office_option').append($('<option>', {
                            value: Event.id,
                            text: Event.name  + ' (' + Event. post_code + ')'
                        }));
                    });
                } else {
                    toastr.options = {
                        "closeButton": true,
                        "progressBar": true
                    }, toastr.error(obj.msg);
                }
            }
        });
    }

}