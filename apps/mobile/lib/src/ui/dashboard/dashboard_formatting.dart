import 'package:intl/intl.dart';
import 'package:tenacity/src/models/class_model.dart';

/// Formatting shared by the role dashboards.
///
/// These live together so the same class name, duration or relative date reads
/// identically whichever dashboard a user is looking at.

/// `Good morning` / `Good afternoon` / `Good evening` for a local hour.
String dashboardGreeting(int hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/// The end of a session that starts at [startsAt] and finishes at the wall
/// clock time [endTime] (`HH:mm`). Falls back to one hour when [endTime] cannot
/// be parsed, which matches the standard class length.
DateTime sessionEndFor(DateTime startsAt, String endTime) {
  final parts = endTime.split(':');
  if (parts.length != 2) return startsAt.add(const Duration(hours: 1));

  final hour = int.tryParse(parts[0]);
  final minute = int.tryParse(parts[1]);
  if (hour == null || minute == null) {
    return startsAt.add(const Duration(hours: 1));
  }

  return DateTime(startsAt.year, startsAt.month, startsAt.day, hour, minute);
}

/// `1 hr`, `2 hrs`, `1.5 hrs`, `45 min`.
String durationLabelFor(Duration duration) {
  final minutes = duration.inMinutes;
  if (minutes <= 0) return '1 hr';
  if (minutes == 60) return '1 hr';
  if (minutes % 60 == 0) return '${minutes ~/ 60} hrs';
  if (minutes > 60) {
    final hours = (minutes / 60).toStringAsFixed(1);
    return '$hours hrs';
  }
  return '$minutes min';
}

/// `Today`, `Yesterday`, `Tomorrow`, else `Wed 15 Jul`.
String relativeDayLabel(DateTime date, DateTime now) {
  final day = DateTime(date.year, date.month, date.day);
  final today = DateTime(now.year, now.month, now.day);
  final difference = today.difference(day).inDays;
  if (difference == 0) return 'Today';
  if (difference == 1) return 'Yesterday';
  if (difference == -1) return 'Tomorrow';
  return DateFormat('EEE d MMM').format(date);
}

/// How long ago something was posted: `just now`, `3h ago`, `yesterday`,
/// `4d ago`, else an absolute `15 Jul`.
String relativeAgeLabel(DateTime date, DateTime now) {
  final difference = now.difference(date.toLocal());
  if (difference.isNegative || difference.inHours < 1) return 'just now';
  if (difference.inHours < 24) return '${difference.inHours}h ago';
  if (difference.inDays == 1) return 'yesterday';
  if (difference.inDays < 7) return '${difference.inDays}d ago';
  return DateFormat('d MMM').format(date.toLocal());
}

/// Turns a stored class type code into the label families and staff recognise.
/// Unknown codes are shown as-is rather than hidden, so a new code added
/// server-side degrades to something readable instead of disappearing.
String formatDashboardClassType(String rawType) {
  const labels = {
    '5-10': 'Years 5–10',
    'stdmath11': 'Year 11 Standard Maths',
    'stdmath12': 'Year 12 Standard Maths',
    'advmath11': 'Year 11 Advanced Maths',
    'advmath12': 'Year 12 Advanced Maths',
    'ex1math11': 'Year 11 Maths Extension 1',
    'ex1math12': 'Year 12 Maths Extension 1',
    'ex2math12': 'Year 12 Maths Extension 2',
    'stdeng11': 'Year 11 Standard English',
    'stdeng12': 'Year 12 Standard English',
    'adveng11': 'Year 11 Advanced English',
    'adveng12': 'Year 12 Advanced English',
    'ex1eng11': 'Year 11 English Extension 1',
    'ex1eng12': 'Year 12 English Extension 1',
    'ex2eng12': 'Year 12 English Extension 2',
  };
  final normalized = rawType.trim().toLowerCase();
  if (normalized.isEmpty) return 'Tutoring class';
  return labels[normalized] ?? rawType.trim();
}

/// A class's title. A class shared by several courses of one year and subject
/// reads "Year 11 Standard & Advanced Maths"; any other class reads as its
/// type does in [formatDashboardClassType].
String formatClassTitle(ClassModel classModel) {
  final courses = classModel.coveredCourses;
  if (courses.length < 2) return formatDashboardClassType(classModel.type);
  final parts = [for (final code in courses) _courseCode.firstMatch(code)];
  final first = parts.first;
  final sameGroup = first != null &&
      parts.every((p) => p != null && p[2] == first[2] && p[3] == first[3]);
  if (!sameGroup) return courses.map(formatDashboardClassType).join(' & ');
  final levels = parts.map((p) => _levelNames[p![1]]!).join(' & ');
  return 'Year ${first[3]} $levels ${first[2] == 'math' ? 'Maths' : 'English'}';
}

final _courseCode = RegExp(r'^(std|adv|ex1|ex2)(math|eng)(11|12)$');
const _levelNames = {
  'std': 'Standard',
  'adv': 'Advanced',
  'ex1': 'Extension 1',
  'ex2': 'Extension 2',
};

/// `Year 9` from a grade of either `9` or `Year 9`. Empty for a student whose
/// year was never recorded.
///
/// The stored grade is free text and both forms are in the data, so prefixing
/// unconditionally produced `Year Year 9` for half the students.
String yearLabelFor(String grade) {
  final trimmed = grade.trim();
  if (trimmed.isEmpty) return '';
  if (trimmed.toLowerCase().startsWith('year')) return trimmed;
  return 'Year $trimmed';
}

/// A student's subject without the year in front of it: `Advanced Maths`
/// rather than `Year 11 Advanced Maths`.
///
/// Derived from [formatDashboardClassType] rather than a second table, so the
/// two cannot drift apart as codes are added. The year is always shown beside
/// this and repeating it only costs room.
///
/// Junior students carry the generic `maths` and `english` codes, which have no
/// class type of their own and so are named here.
String studentSubjectLabel(String code) {
  final trimmed = code.trim();
  if (trimmed.isEmpty) return '';

  const generic = {'maths': 'Maths', 'english': 'English'};
  final normalized = trimmed.toLowerCase();
  if (generic.containsKey(normalized)) return generic[normalized]!;

  return formatDashboardClassType(trimmed)
      .replaceFirst(RegExp(r'^Year\s+\d+\s+'), '');
}

/// `Year 9 · Maths, English` — the two things an admin needs to place a
/// student, in one line.
///
/// It earns its place in the mixed `Years 5–10` classes, where the room holds
/// six years doing two different subjects and a name alone says neither.
/// Empty when the record carries no year and no subjects.
String studentYearAndSubjects({
  required String grade,
  required List<String> subjects,
}) {
  final year = yearLabelFor(grade);
  final named = subjects
      .map(studentSubjectLabel)
      .where((subject) => subject.isNotEmpty)
      .toList(growable: false);

  return [
    if (year.isNotEmpty) year,
    if (named.isNotEmpty) named.join(', '),
  ].join(' · ');
}

/// Joins names the way the designs do: `Ella`, `Ella & Max`,
/// `Ella, Max & Sofia`.
String joinNames(List<String> names) {
  final cleaned = names.where((n) => n.trim().isNotEmpty).toList();
  if (cleaned.isEmpty) return '';
  if (cleaned.length == 1) return cleaned.first;
  return '${cleaned.sublist(0, cleaned.length - 1).join(', ')} & ${cleaned.last}';
}

/// Money as families expect to see it: `$180.00`.
String formatCurrency(double amount) =>
    NumberFormat.currency(symbol: r'$', decimalDigits: 2).format(amount);

/// The compact form used in the header metric strip, where space is tight:
/// `$180` when the cents are zero, `$180.50` when they are not.
String formatCurrencyShort(double amount) {
  final rounded = (amount * 100).round();
  if (rounded % 100 == 0) {
    return NumberFormat.currency(symbol: r'$', decimalDigits: 0).format(amount);
  }
  return formatCurrency(amount);
}
