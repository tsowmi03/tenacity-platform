import 'package:flutter/foundation.dart';
import 'package:tenacity/src/models/attendance_model.dart';

enum ClassEnrollmentState {
  pending,
  open,
  full,
}

extension ClassEnrollmentStateExtension on ClassEnrollmentState {
  String get value {
    switch (this) {
      case ClassEnrollmentState.pending:
        return 'pending';
      case ClassEnrollmentState.open:
        return 'open';
      case ClassEnrollmentState.full:
        return 'full';
    }
  }
}

@immutable
class ClassModel {
  static const int defaultMinimumStudentsToOpen = 2;

  final String id;
  final String type;
  final String dayOfWeek;
  final String startTime;
  final String endTime;
  final int capacity;
  final int minimumStudentsToOpen;
  final List<String> enrolledStudents;
  final List<String> tutors;

  /// Every Year 11 or 12 course the class is for, when it covers more than
  /// one (Standard and Advanced sharing a room). Read through [coveredCourses].
  final List<String> courses;

  const ClassModel({
    required this.id,
    required this.type,
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    required this.capacity,
    this.minimumStudentsToOpen = defaultMinimumStudentsToOpen,
    required this.enrolledStudents,
    required this.tutors,
    this.courses = const [],
  });

  factory ClassModel.fromMap(Map<String, dynamic> data, String documentId) {
    return ClassModel(
      id: documentId,
      type: data['type'] ?? '',
      dayOfWeek: data['day'] ?? '',
      startTime: data['startTime'] ?? '',
      endTime: data['endTime'] ?? '',
      capacity: data['capacity'] ?? 0,
      minimumStudentsToOpen:
          data['minStudentsToOpen'] ?? defaultMinimumStudentsToOpen,
      enrolledStudents: List<String>.from(data['enrolledStudents'] ?? []),
      tutors: List<String>.from(data['tutors'] ?? []),
      courses: [
        for (final course
            in (data['courses'] is List ? data['courses'] as List : const []))
          if (course is String && course.trim().isNotEmpty)
            course.trim().toLowerCase(),
      ],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'type': type,
      'day': dayOfWeek,
      'startTime': startTime,
      'endTime': endTime,
      'capacity': capacity,
      'minStudentsToOpen': minimumStudentsToOpen,
      'enrolledStudents': enrolledStudents,
      'tutors': tutors,
      'courses': courses,
    };
  }

  /// The Year 11 and 12 courses this class is for. The `courses` list counts
  /// only while it includes the class's own [type], so a type changed somewhere
  /// that doesn't know about the list is never contradicted by it. Empty for a
  /// Years 5–10 class.
  List<String> get coveredCourses {
    final own = type.trim().toLowerCase();
    if (courses.contains(own)) return courses;
    return own.contains('11') || own.contains('12') ? [own] : const [];
  }

  /// Whether two classes teach the same thing, so a student can swap between
  /// them. Years 5–10 classes compare by type, as they always have.
  bool sameOfferingAs(ClassModel other) {
    final mine = coveredCourses.toSet();
    final theirs = other.coveredCourses.toSet();
    if (mine.isEmpty && theirs.isEmpty) return type == other.type;
    return mine.length == theirs.length && mine.containsAll(theirs);
  }

  /// Everyone expected at one session.
  ///
  /// The week's own booking list is the answer whenever it exists: it already
  /// carries the permanent roster plus that week's visitors, *minus* anyone
  /// who cancelled or notified an absence — see [Attendance.attendance].
  /// [enrolledStudents] is only the fallback for a week with no document yet.
  ///
  /// This used to union the two, which meant a removal from the booking list
  /// had no effect: a child whose parent notified an absence was added straight
  /// back by the permanent roster. They then sat unmarkable on the roll, so
  /// [Attendance.isRollCompleteFor] could never be satisfied and the session
  /// stayed outstanding — and the tutor's feedback prompt, which waits for a
  /// complete roll, never appeared at all.
  ///
  /// This is the set a roll has to cover before it counts as complete, and the
  /// denominator of `ROLL n/m`. Five screens derived it separately and had to
  /// agree; they now share this.
  Set<String> rosterFor(Attendance? attendance) {
    if (attendance == null) return enrolledStudents.toSet();
    return attendance.attendance.toSet();
  }

  int get permanentEnrollmentCount => enrolledStudents.length;

  int get permanentSpotsRemaining {
    final remaining = capacity - permanentEnrollmentCount;
    if (remaining < 0) return 0;
    return remaining;
  }

  ClassEnrollmentState get enrollmentState {
    if (permanentSpotsRemaining <= 0) {
      return ClassEnrollmentState.full;
    }
    if (permanentEnrollmentCount < minimumStudentsToOpen) {
      return ClassEnrollmentState.pending;
    }
    return ClassEnrollmentState.open;
  }

  bool get canAcceptParentPermanentEnrollment {
    return enrollmentState == ClassEnrollmentState.open;
  }

  ClassModel copyWith({
    String? id,
    String? type,
    String? dayOfWeek,
    String? startTime,
    String? endTime,
    int? capacity,
    int? minimumStudentsToOpen,
    List<String>? enrolledStudents,
    List<String>? tutors,
    List<String>? courses,
  }) {
    return ClassModel(
      id: id ?? this.id,
      type: type ?? this.type,
      dayOfWeek: dayOfWeek ?? this.dayOfWeek,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      capacity: capacity ?? this.capacity,
      minimumStudentsToOpen:
          minimumStudentsToOpen ?? this.minimumStudentsToOpen,
      enrolledStudents: enrolledStudents ?? this.enrolledStudents,
      tutors: tutors ?? this.tutors,
      courses: courses ?? this.courses,
    );
  }
}
