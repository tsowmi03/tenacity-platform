import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenacity/src/helpers/google_review_card_policy.dart';
import 'package:tenacity/src/services/google_review_service.dart';

/// Term 3 ended Friday 25 September 2026: the most recent finished term.
final _lastTermEnd = DateTime(2026, 9, 25);

GoogleReviewCardInput _input({
  bool isParent = true,
  DateTime? accountCreatedAt,
  bool withoutCreationDate = false,
  bool noFinishedTerm = false,
  GoogleReviewOutcome? outcome,
}) {
  return GoogleReviewCardInput(
    isParent: isParent,
    // Joined in Term 3 unless a test says otherwise.
    accountCreatedAt:
        withoutCreationDate ? null : accountCreatedAt ?? DateTime(2026, 8, 3),
    lastFinishedTermEnd: noFinishedTerm ? null : _lastTermEnd,
    outcome: outcome,
  );
}

void main() {
  group('evaluateGoogleReviewCard', () {
    test('shows to a family who joined during a term that has finished', () {
      expect(
        evaluateGoogleReviewCard(_input()),
        GoogleReviewCardDecision.show,
      );
    });

    test('shows to a family who joined the day before that term ended', () {
      expect(
        evaluateGoogleReviewCard(
          _input(accountCreatedAt: DateTime(2026, 9, 24, 23, 59)),
        ),
        GoogleReviewCardDecision.show,
      );
    });

    test('hides from a family who joined during the term now running', () {
      expect(
        evaluateGoogleReviewCard(
          _input(accountCreatedAt: DateTime(2026, 11, 2, 9)),
        ),
        GoogleReviewCardDecision.joinedSinceLastTerm,
      );
    });

    test('hides from a family accepted in the holidays, before a lesson', () {
      // After Term 3 ended, before Term 4 began on 12 October.
      expect(
        evaluateGoogleReviewCard(
          _input(accountCreatedAt: DateTime(2026, 10, 1)),
        ),
        GoogleReviewCardDecision.joinedSinceLastTerm,
      );
    });

    test('hides from a family who joined at the moment the term ended', () {
      expect(
        evaluateGoogleReviewCard(_input(accountCreatedAt: _lastTermEnd)),
        GoogleReviewCardDecision.joinedSinceLastTerm,
      );
    });

    test('hides once the family has tapped it', () {
      expect(
        evaluateGoogleReviewCard(_input(outcome: GoogleReviewOutcome.tapped)),
        GoogleReviewCardDecision.alreadyTapped,
      );
    });

    test('hides once the family has dismissed it', () {
      expect(
        evaluateGoogleReviewCard(
          _input(outcome: GoogleReviewOutcome.dismissed),
        ),
        GoogleReviewCardDecision.alreadyDismissed,
      );
    });

    test('hides from anyone who is not a parent', () {
      expect(
        evaluateGoogleReviewCard(_input(isParent: false)),
        GoogleReviewCardDecision.notParent,
      );
    });

    test('hides when no term has finished yet', () {
      expect(
        evaluateGoogleReviewCard(_input(noFinishedTerm: true)),
        GoogleReviewCardDecision.noFinishedTerm,
      );
    });

    test('shows to an old account that has no creation date', () {
      expect(
        evaluateGoogleReviewCard(_input(withoutCreationDate: true)),
        GoogleReviewCardDecision.show,
      );
    });

    test('an answer is checked first: still hidden with no finished term', () {
      expect(
        evaluateGoogleReviewCard(
          _input(noFinishedTerm: true, outcome: GoogleReviewOutcome.dismissed),
        ),
        GoogleReviewCardDecision.alreadyDismissed,
      );
    });
  });

  group('GoogleReviewCardRecord.fromUserData', () {
    test('reads a parent who has never seen the card', () {
      final record = GoogleReviewCardRecord.fromUserData({
        'role': 'parent',
        'createdAt': Timestamp.fromDate(DateTime(2026, 8, 3, 10)),
      });

      expect(record.accountCreatedAt, DateTime(2026, 8, 3, 10));
      expect(record.shown, isFalse);
      expect(record.outcome, isNull);
    });

    test('reads a card that was shown and then dismissed', () {
      final record = GoogleReviewCardRecord.fromUserData({
        'googleReviewCard': {
          'shownAt': Timestamp.fromDate(DateTime(2026, 10, 14)),
          'outcome': 'dismissed',
          'outcomeAt': Timestamp.fromDate(DateTime(2026, 10, 15)),
        },
      });

      expect(record.shown, isTrue);
      expect(record.outcome, GoogleReviewOutcome.dismissed);
    });

    test('reads a tapped card', () {
      final record = GoogleReviewCardRecord.fromUserData({
        'googleReviewCard': {'outcome': 'tapped'},
      });

      expect(record.shown, isFalse);
      expect(record.outcome, GoogleReviewOutcome.tapped);
    });

    test('counts a showing whose server time has not arrived yet', () {
      // A pending server timestamp reads back as null until the write lands.
      final record = GoogleReviewCardRecord.fromUserData({
        'googleReviewCard': {'shownAt': null},
      });

      expect(record.shown, isTrue);
    });

    test('an account with no creation date, or an unreadable one, has none',
        () {
      expect(
        GoogleReviewCardRecord.fromUserData({'role': 'parent'})
            .accountCreatedAt,
        isNull,
      );
      expect(
        GoogleReviewCardRecord.fromUserData({'createdAt': '2026-08-03'})
            .accountCreatedAt,
        isNull,
      );
    });

    test('an answer this build cannot read keeps the card away', () {
      final record = GoogleReviewCardRecord.fromUserData({
        'googleReviewCard': {'outcome': 'reviewed'},
      });

      expect(record.outcome, GoogleReviewOutcome.dismissed);
    });

    test('carries the last finished term alongside the document', () {
      final record = GoogleReviewCardRecord.fromUserData(
        {'role': 'parent'},
        lastFinishedTermEnd: _lastTermEnd,
      );

      expect(record.lastFinishedTermEnd, _lastTermEnd);
      expect(
        record,
        isNot(GoogleReviewCardRecord.fromUserData({'role': 'parent'})),
      );
    });

    test('a missing document reads as never shown', () {
      final record = GoogleReviewCardRecord.fromUserData(null);

      expect(record.accountCreatedAt, isNull);
      expect(record.shown, isFalse);
      expect(record.outcome, isNull);
    });
  });

  test('the review link is the Google profile the website links to', () {
    expect(googleReviewUrl, 'https://share.google/wNC97I7Dd8AQpBY2u');
  });
}
