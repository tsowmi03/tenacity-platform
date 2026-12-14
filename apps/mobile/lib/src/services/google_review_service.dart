import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:tenacity/src/helpers/google_review_card_policy.dart';
import 'package:url_launcher/url_launcher.dart';

/// Where "Leave a review" goes (MOB-72): Tenacity's Google profile, the same
/// link the website's "5.0 on Google" badge uses. The one place to change if
/// it is swapped for a direct "write a review" link.
const googleReviewUrl = 'https://share.google/wNC97I7Dd8AQpBY2u';

/// The field on `users/{uid}` that remembers the card:
/// `{shownAt, outcome, outcomeAt}`. On the parent's own document rather than
/// the device, so a card answered on one phone is gone from every other.
const googleReviewCardField = 'googleReviewCard';

/// What a parent's user document says about the Google review card.
@immutable
class GoogleReviewCardRecord {
  /// When the account was created, or null on an account with no date.
  final DateTime? accountCreatedAt;

  /// Whether the first showing has been recorded.
  final bool shown;

  /// What the family did with the card, or null if nothing yet.
  final GoogleReviewOutcome? outcome;

  const GoogleReviewCardRecord({
    required this.accountCreatedAt,
    required this.shown,
    required this.outcome,
  });

  /// Reads the record out of a `users/{uid}` document.
  factory GoogleReviewCardRecord.fromUserData(Map<String, dynamic>? data) {
    final createdAt = data?['createdAt'];
    final card = data?[googleReviewCardField];
    final cardMap = card is Map ? card : const <Object?, Object?>{};

    return GoogleReviewCardRecord(
      accountCreatedAt: createdAt is Timestamp ? createdAt.toDate() : null,
      // The key, not its value: a server timestamp that has not reached the
      // server yet reads back as null, and the card has still been shown.
      shown: cardMap.containsKey('shownAt'),
      outcome: _outcomeFrom(cardMap['outcome']),
    );
  }

  static GoogleReviewOutcome? _outcomeFrom(Object? value) {
    if (value == null) return null;
    for (final outcome in GoogleReviewOutcome.values) {
      if (outcome.wireName == value) return outcome;
    }
    // An answer this build cannot read is still an answer. Treated as
    // dismissed so the card stays away rather than coming back.
    return GoogleReviewOutcome.dismissed;
  }

  @override
  bool operator ==(Object other) =>
      other is GoogleReviewCardRecord &&
      other.accountCreatedAt == accountCreatedAt &&
      other.shown == shown &&
      other.outcome == outcome;

  @override
  int get hashCode => Object.hash(accountCreatedAt, shown, outcome);
}

/// Reads and writes the Google review card's state, and opens the review page.
///
/// The Firestore rules let a parent write only this field on their own
/// document, stamp each time from the server clock, and set each part once.
class GoogleReviewService {
  GoogleReviewService({
    FirebaseFirestore? firestore,
    Future<bool> Function(Uri url)? launch,
  })  : _firestore = firestore,
        _launch = launch ?? _launchExternally;

  final FirebaseFirestore? _firestore;
  final Future<bool> Function(Uri url) _launch;

  DocumentReference<Map<String, dynamic>> _userRef(String uid) =>
      (_firestore ?? FirebaseFirestore.instance).collection('users').doc(uid);

  /// The card's state for [uid], kept current: an answer given on another
  /// device arrives here without a restart.
  Stream<GoogleReviewCardRecord> watch(String uid) => _userRef(uid)
      .snapshots()
      .map((snapshot) => GoogleReviewCardRecord.fromUserData(snapshot.data()));

  /// Records that the card was shown for the first time. Completes once the
  /// server has accepted it, and fails if it was already recorded.
  Future<void> recordShown(String uid) => _userRef(uid).update({
        '$googleReviewCardField.shownAt': FieldValue.serverTimestamp(),
      });

  /// Records the family's answer. Final: the rules refuse a second one.
  Future<void> recordOutcome(String uid, GoogleReviewOutcome outcome) =>
      _userRef(uid).update({
        '$googleReviewCardField.outcome': outcome.wireName,
        '$googleReviewCardField.outcomeAt': FieldValue.serverTimestamp(),
      });

  /// Opens the Google review page outside the app. False if nothing could
  /// open it.
  Future<bool> openReviewPage() => _launch(Uri.parse(googleReviewUrl));
}

Future<bool> _launchExternally(Uri url) =>
    launchUrl(url, mode: LaunchMode.externalApplication);
