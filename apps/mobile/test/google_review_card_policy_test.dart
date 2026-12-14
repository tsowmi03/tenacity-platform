import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenacity/src/helpers/google_review_card_policy.dart';
import 'package:tenacity/src/services/google_review_service.dart';

/// Term 4 begins Monday 12 October 2026.
final _termStart = DateTime(2026, 10, 12);

GoogleReviewCardInput _input({
  bool isParent = true,
  DateTime? accountCreatedAt,
  bool withoutCreationDate = false,
  bool withoutTerm = false,
  GoogleReviewOutcome? outcome,
}) {
  return GoogleReviewCardInput(
    isParent: isParent,
    // Joined in Term 3 unless a test says otherwise.
    accountCreatedAt:
        withoutCreationDate ? null : accountCreatedAt ?? DateTime(2026, 8, 3),
    activeTermStart: withoutTerm ? null : _termStart,
    outcome: outcome,
  );
}

void main() {
  group('evaluateGoogleReviewCard', () {
    test('shows to a family who joined before this term', () {
      expect(
        evaluateGoogleReviewCard(_input()),
        GoogleReviewCardDecision.show,
      );
    });

    test('shows to a family who joined the day before the term began', () {
      expect(
        evaluateGoogleReviewCard(
          _input(accountCreatedAt: DateTime(2026, 10, 11, 23, 59)),
        ),
        GoogleReviewCardDecision.show,
      );
    });

    test('hides from a family who joined during this term', () {
      expect(
        evaluateGoogleReviewCard(
          _input(accountCreatedAt: DateTime(2026, 11, 2, 9)),
        ),
        GoogleReviewCardDecision.joinedThisTerm,
      );
    });

    test('hides from a family who joined on the first day of this term', () {
      expect(
        evaluateGoogleReviewCard(_input(accountCreatedAt: _termStart)),
        GoogleReviewCardDecision.joinedThisTerm,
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

    test('hides when no term is running', () {
      expect(
        evaluateGoogleReviewCard(_input(withoutTerm: true)),
        GoogleReviewCardDecision.noActiveTerm,
      );
    });

    test('shows to an old account that has no creation date', () {
      expect(
        evaluateGoogleReviewCard(_input(withoutCreationDate: true)),
        GoogleReviewCardDecision.show,
      );
    });

    test('an answer outlasts the term: still hidden with no term running', () {
      expect(
        evaluateGoogleReviewCard(
          _input(withoutTerm: true, outcome: GoogleReviewOutcome.dismissed),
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
