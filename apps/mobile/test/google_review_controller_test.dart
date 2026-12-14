import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenacity/src/controllers/google_review_controller.dart';
import 'package:tenacity/src/helpers/google_review_card_policy.dart';
import 'package:tenacity/src/models/app_user_model.dart';
import 'package:tenacity/src/models/parent_model.dart';
import 'package:tenacity/src/models/tutor_model.dart';
import 'package:tenacity/src/services/analytics_service.dart';
import 'package:tenacity/src/services/google_review_service.dart';

/// Term 3 ended Friday 25 September 2026: the most recent finished term.
final _lastTermEnd = DateTime(2026, 9, 25);

AppUser _parent({String uid = 'p1'}) => Parent(
      uid: uid,
      firstName: 'Pat',
      lastName: 'Parent',
      email: '$uid@example.com',
      fcmTokens: const [],
      students: const [],
      phone: '0400',
      unreadChats: const {},
      activeChats: const [],
    );

AppUser _tutor() => Tutor(
      uid: 't1',
      role: 'tutor',
      firstName: 'Tess',
      lastName: 'Tutor',
      email: 't1@example.com',
      fcmTokens: const [],
      phone: '0400',
      unreadChats: const {},
      activeChats: const [],
    );

/// A family who joined in Term 3 and has never seen the card.
GoogleReviewCardRecord _record({
  DateTime? accountCreatedAt,
  bool shown = false,
  GoogleReviewOutcome? outcome,
  bool noFinishedTerm = false,
}) =>
    GoogleReviewCardRecord(
      accountCreatedAt: accountCreatedAt ?? DateTime(2026, 8, 3),
      shown: shown,
      outcome: outcome,
      lastFinishedTermEnd: noFinishedTerm ? null : _lastTermEnd,
    );

/// Stands in for Firestore and the browser. Emits synchronously, so a test
/// sees the controller's reaction on the next line.
class _FakeService extends GoogleReviewService {
  final watched = <String>[];
  final shownWrites = <String>[];
  final outcomeWrites = <(String, GoogleReviewOutcome)>[];
  int openCalls = 0;

  bool pageOpens = true;
  bool openThrows = false;
  bool shownWriteFails = false;
  bool outcomeWriteFails = false;

  /// Set to hold the first-showing write open, as an offline write is.
  Completer<void>? shownGate;

  final _streams = <String, StreamController<GoogleReviewCardRecord>>{};

  StreamController<GoogleReviewCardRecord> _streamFor(String uid) =>
      _streams[uid] ??=
          StreamController<GoogleReviewCardRecord>.broadcast(sync: true);

  void emit(String uid, GoogleReviewCardRecord record) =>
      _streamFor(uid).add(record);

  void fail(String uid) => _streamFor(uid).addError(StateError('denied'));

  bool isWatching(String uid) => _streamFor(uid).hasListener;

  @override
  Stream<GoogleReviewCardRecord> watch(String uid) {
    watched.add(uid);
    return _streamFor(uid).stream;
  }

  @override
  Future<void> recordShown(String uid) async {
    shownWrites.add(uid);
    await shownGate?.future;
    if (shownWriteFails) throw StateError('already recorded');
  }

  @override
  Future<void> recordOutcome(String uid, GoogleReviewOutcome outcome) async {
    outcomeWrites.add((uid, outcome));
    if (outcomeWriteFails) throw StateError('refused');
  }

  @override
  Future<bool> openReviewPage() async {
    openCalls++;
    if (openThrows) throw StateError('no browser');
    return pageOpens;
  }
}

class _Harness {
  _Harness({AppUser? user}) {
    controller = GoogleReviewController(
      service: service,
      capture: (event, properties) => events.add((event, properties)),
    )
      ..addListener(() => notifications++)
      ..update(user: user ?? _parent());
  }

  final service = _FakeService();
  final events = <(AppEvent, Map<String, Object?>)>[];
  late final GoogleReviewController controller;
  int notifications = 0;

  bool get showsCard => controller.shouldShowCard();

  List<AppEvent> get eventNames => [for (final event in events) event.$1];

  /// Lets the controller's unawaited writes finish.
  Future<void> settle() => Future<void>.delayed(Duration.zero);

  /// A screen to show a snackbar on, and its context.
  Future<BuildContext> pumpScreen(WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: SizedBox.shrink(key: Key('screen'))),
      ),
    );
    return tester.element(find.byKey(const Key('screen')));
  }
}

void main() {
  group('whether the card shows', () {
    test('hidden until the parent\'s document has been read', () {
      final h = _Harness();

      expect(h.showsCard, isFalse);
      expect(h.service.watched, ['p1']);
    });

    test('shows to a parent who joined before this term', () {
      final h = _Harness();
      h.service.emit('p1', _record());

      expect(h.showsCard, isTrue);
      expect(h.notifications, 1);
    });

    test('an unrelated change to the document rebuilds nothing', () {
      final h = _Harness();
      h.service.emit('p1', _record());
      h.service.emit('p1', _record());

      expect(h.notifications, 1);
    });

    test('hidden from a parent who joined during this term', () {
      final h = _Harness();
      h.service.emit(
        'p1',
        _record(accountCreatedAt: DateTime(2026, 11, 2)),
      );

      expect(h.showsCard, isFalse);
    });

    test('shows to a parent whose account has no creation date', () {
      final h = _Harness();
      h.service.emit(
        'p1',
        GoogleReviewCardRecord(
          accountCreatedAt: null,
          shown: false,
          outcome: null,
          lastFinishedTermEnd: _lastTermEnd,
        ),
      );

      expect(h.showsCard, isTrue);
    });

    test('hidden when no term has finished yet', () {
      final h = _Harness();
      h.service.emit('p1', _record(noFinishedTerm: true));

      expect(h.showsCard, isFalse);
    });

    test('hidden from a parent accepted in the holidays, before a lesson', () {
      final h = _Harness();
      // Accepted after Term 3 ended and before Term 4 began.
      h.service.emit('p1', _record(accountCreatedAt: DateTime(2026, 10, 1)));

      expect(h.showsCard, isFalse);
    });

    test('hidden once it has been tapped or dismissed', () {
      final h = _Harness();

      h.service.emit('p1', _record(outcome: GoogleReviewOutcome.tapped));
      expect(h.showsCard, isFalse);

      h.service.emit('p1', _record(outcome: GoogleReviewOutcome.dismissed));
      expect(h.showsCard, isFalse);
    });

    test('a tutor is never asked, and their document is never watched', () {
      final h = _Harness(user: _tutor());

      expect(h.service.watched, isEmpty);
      expect(h.showsCard, isFalse);

      h.controller.cardShown();
      h.controller.dismiss();
      expect(h.service.shownWrites, isEmpty);
      expect(h.service.outcomeWrites, isEmpty);
      expect(h.events, isEmpty);
    });

    test('hidden when the document cannot be read', () {
      final h = _Harness();
      h.service.emit('p1', _record());
      expect(h.showsCard, isTrue);

      h.service.fail('p1');

      expect(h.showsCard, isFalse);
    });

    test('an answer given on another device takes the card away', () {
      final h = _Harness();
      h.service.emit('p1', _record(shown: true));
      expect(h.showsCard, isTrue);

      h.service.emit(
        'p1',
        _record(shown: true, outcome: GoogleReviewOutcome.dismissed),
      );

      expect(h.showsCard, isFalse);
    });
  });

  group('first showing', () {
    test('is recorded and reported once, however often the card rebuilds',
        () async {
      final h = _Harness();
      h.service.emit('p1', _record());

      h.controller.cardShown();
      h.controller.cardShown();
      await h.settle();
      h.controller.cardShown();
      await h.settle();

      expect(h.service.shownWrites, ['p1']);
      expect(h.eventNames, [AppEvent.googleReviewCardShown]);
      expect(h.events.single.$2, isEmpty);
    });

    test('is not repeated for a family already shown the card', () async {
      final h = _Harness();
      h.service.emit('p1', _record(shown: true));

      h.controller.cardShown();
      await h.settle();

      expect(h.service.shownWrites, isEmpty);
      expect(h.events, isEmpty);
    });

    test('is reported only once the server has accepted it', () async {
      final h = _Harness();
      h.service.shownGate = Completer<void>();
      h.service.emit('p1', _record());

      h.controller.cardShown();
      await h.settle();
      expect(h.service.shownWrites, ['p1']);
      expect(h.events, isEmpty);

      h.service.shownGate!.complete();
      await h.settle();
      expect(h.eventNames, [AppEvent.googleReviewCardShown]);
    });

    test('is not reported when another device recorded it first', () async {
      final h = _Harness();
      h.service.shownWriteFails = true;
      h.service.emit('p1', _record());

      h.controller.cardShown();
      await h.settle();

      expect(h.service.shownWrites, ['p1']);
      expect(h.events, isEmpty);
      // The card itself still shows: only the report is skipped.
      expect(h.showsCard, isTrue);
    });

    test('does nothing before the document has been read', () async {
      final h = _Harness();

      h.controller.cardShown();
      await h.settle();

      expect(h.service.shownWrites, isEmpty);
    });
  });

  group('dismissing', () {
    test('hides the card at once, saves the answer and reports it', () async {
      final h = _Harness();
      h.service.emit('p1', _record(shown: true));
      final before = h.notifications;

      h.controller.dismiss();

      expect(h.showsCard, isFalse);
      expect(h.notifications, before + 1);
      expect(
        h.service.outcomeWrites,
        [('p1', GoogleReviewOutcome.dismissed)],
      );
      expect(h.eventNames, [AppEvent.googleReviewCardDismissed]);
      expect(h.events.single.$2, isEmpty);
    });

    test('a second dismissal changes nothing', () async {
      final h = _Harness();
      h.service.emit('p1', _record(shown: true));

      h.controller.dismiss();
      h.controller.dismiss();
      await h.settle();

      expect(h.service.outcomeWrites, hasLength(1));
      expect(h.events, hasLength(1));
    });

    test('stays hidden this session even if the answer was not saved',
        () async {
      final h = _Harness();
      h.service.outcomeWriteFails = true;
      h.service.emit('p1', _record(shown: true));

      h.controller.dismiss();
      await h.settle();
      // The server's copy, still without an answer, comes back.
      h.service.emit('p1', _record(shown: true));

      expect(h.showsCard, isFalse);
    });
  });

  group('tapping', () {
    testWidgets('opens the review page, then the card is gone for good',
        (tester) async {
      final h = _Harness();
      final context = await h.pumpScreen(tester);
      h.service.emit('p1', _record(shown: true));

      await h.controller.openReviewPage(context);
      await tester.pump();

      expect(h.service.openCalls, 1);
      expect(h.showsCard, isFalse);
      expect(h.service.outcomeWrites, [('p1', GoogleReviewOutcome.tapped)]);
      expect(h.eventNames, [AppEvent.googleReviewCardTapped]);
      expect(h.events.single.$2, {'opened': true});
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets('a page that will not open leaves the card and says so',
        (tester) async {
      final h = _Harness();
      final context = await h.pumpScreen(tester);
      h.service.pageOpens = false;
      h.service.emit('p1', _record(shown: true));

      await h.controller.openReviewPage(context);
      await tester.pump();

      expect(h.showsCard, isTrue);
      expect(h.service.outcomeWrites, isEmpty);
      expect(h.events.single.$1, AppEvent.googleReviewCardTapped);
      expect(h.events.single.$2, {'opened': false});
      expect(
        find.text("Couldn't open Google reviews. Please try again."),
        findsOneWidget,
      );

      // The parent can try again, and this time it works.
      h.service.pageOpens = true;
      await h.controller.openReviewPage(context);
      expect(h.showsCard, isFalse);
      expect(h.service.outcomeWrites, [('p1', GoogleReviewOutcome.tapped)]);
    });

    testWidgets('a launcher that throws is treated as not opening',
        (tester) async {
      final h = _Harness();
      final context = await h.pumpScreen(tester);
      h.service.openThrows = true;
      h.service.emit('p1', _record(shown: true));

      await h.controller.openReviewPage(context);
      await tester.pump();

      expect(h.showsCard, isTrue);
      expect(h.service.outcomeWrites, isEmpty);
      expect(h.events.single.$2, {'opened': false});
    });

    testWidgets('a tap after dismissing opens nothing', (tester) async {
      final h = _Harness();
      final context = await h.pumpScreen(tester);
      h.service.emit('p1', _record(shown: true));

      h.controller.dismiss();
      await h.controller.openReviewPage(context);

      expect(h.service.openCalls, 0);
      expect(h.service.outcomeWrites, [('p1', GoogleReviewOutcome.dismissed)]);
    });
  });

  group('who is signed in', () {
    test('a different parent starts from their own document', () {
      final h = _Harness();
      h.service.emit('p1', _record(shown: true));
      h.controller.dismiss();
      expect(h.showsCard, isFalse);

      h.controller.update(user: _parent(uid: 'p2'));

      expect(h.service.watched, ['p1', 'p2']);
      expect(h.service.isWatching('p1'), isFalse);
      // Unknown again until the second parent's document is read.
      expect(h.showsCard, isFalse);
      h.service.emit('p2', _record());
      expect(h.showsCard, isTrue);
    });

    test('signing out stops watching and hides the card', () {
      final h = _Harness();
      h.service.emit('p1', _record());

      h.controller.update(user: null);

      expect(h.service.isWatching('p1'), isFalse);
      expect(h.showsCard, isFalse);
    });

    test('the same parent again keeps the one watch', () {
      final h = _Harness();

      h.controller.update(user: _parent());
      h.controller.update(user: _parent());

      expect(h.service.watched, ['p1']);
    });

    test('nothing is sent while the provider is updating it', () {
      final h = _Harness();
      h.service.emit('p1', _record());
      final before = h.notifications;

      // update() runs during a build, where notifying would throw.
      h.controller.update(user: _parent(uid: 'p2'));
      h.controller.update(user: null);

      expect(h.notifications, before);
    });
  });

  test('the three events have the names PostHog dashboards will use', () {
    expect(
      AppEvent.googleReviewCardShown.eventName,
      'google_review_card_shown',
    );
    expect(
      AppEvent.googleReviewCardTapped.eventName,
      'google_review_card_tapped',
    );
    expect(
      AppEvent.googleReviewCardDismissed.eventName,
      'google_review_card_dismissed',
    );
  });
}
