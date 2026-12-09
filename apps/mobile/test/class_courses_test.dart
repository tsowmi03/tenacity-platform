import 'package:flutter_test/flutter_test.dart';
import 'package:tenacity/src/controllers/timetable_controller.dart';
import 'package:tenacity/src/models/class_model.dart';
import 'package:tenacity/src/services/audit_service.dart';
import 'package:tenacity/src/services/timetable_service.dart';
import 'package:tenacity/src/ui/dashboard/dashboard_formatting.dart';

/// Standard and Advanced students can share one Year 11 class. The class keeps
/// one course in `type` and lists every course it covers in `courses` (MOB-74).
void main() {
  ClassModel senior(String type, [List<String> courses = const []]) =>
      ClassModel.fromMap({
        'type': type,
        'courses': courses,
        'day': 'Tuesday',
        'startTime': '19:00',
        'endTime': '21:00',
        'capacity': 8,
      }, 'class-$type');

  final shared = senior('advmath11', ['stdmath11', 'ADVMATH11']);
  final controller = TimetableController(
    service: _UnusedTimetableService(),
    auditService: _UnusedAuditService(),
  );

  group('who sees a class', () {
    test('a shared class suits a student taking any course it covers', () {
      expect(controller.isEligibleClass(shared, {'stdmath11'}), isTrue);
      expect(controller.isEligibleClass(shared, {'advmath11'}), isTrue);
      expect(controller.isEligibleClass(shared, {'ex1math11'}), isFalse);
      expect(controller.isEligibleClass(shared, {'maths'}), isFalse);
    });

    test('a class without a list keeps the exact-match rule', () {
      final advanced = senior('advmath11');
      expect(controller.isEligibleClass(advanced, {'advmath11'}), isTrue);
      expect(controller.isEligibleClass(advanced, {'stdmath11'}), isFalse);
    });

    test('a list that no longer includes the type is ignored', () {
      // The type was changed somewhere that doesn't write the list.
      final retyped = senior('ex1math11', ['stdmath11', 'advmath11']);
      expect(retyped.coveredCourses, ['ex1math11']);
      expect(controller.isEligibleClass(retyped, {'stdmath11'}), isFalse);
      expect(senior('5-10', ['stdmath11']).coveredCourses, isEmpty);
    });

    test('Years 5 to 10 classes are unchanged', () {
      final weekly = senior('5-10');
      expect(controller.isEligibleClass(weekly, {'maths'}), isTrue);
      expect(controller.isEligibleClass(weekly, {'advmath11'}), isFalse);
    });
  });

  group('swapping', () {
    test('two classes covering the same courses are alike, in any order', () {
      final other = senior('stdmath11', ['advmath11', 'stdmath11']);
      expect(shared.sameOfferingAs(other), isTrue);
      expect(shared.sameOfferingAs(senior('advmath11')), isFalse);
      expect(senior('5-10').sameOfferingAs(senior('5-10')), isTrue);
    });
  });

  group('titles', () {
    test('names every level of a shared class', () {
      expect(formatClassTitle(shared), 'Year 11 Standard & Advanced Maths');
      expect(
        formatClassTitle(senior('adveng12', ['adveng12', 'ex1eng12'])),
        'Year 12 Advanced & Extension 1 English',
      );
    });

    test('a single-course class reads as its type always has', () {
      expect(formatClassTitle(senior('advmath11')), 'Year 11 Advanced Maths');
      expect(formatClassTitle(senior('5-10')), 'Years 5–10');
    });
  });
}

class _UnusedTimetableService implements TimetableService {
  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError('${invocation.memberName}');
}

class _UnusedAuditService implements AuditService {
  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError('${invocation.memberName}');
}
