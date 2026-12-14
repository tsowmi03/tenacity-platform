import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:tenacity/src/helpers/google_review_card_policy.dart';
import 'package:tenacity/src/models/app_user_model.dart';
import 'package:tenacity/src/services/analytics_service.dart';
import 'package:tenacity/src/services/google_review_service.dart';

/// The controller provided above [context], or null where there is none.
///
/// Like `maybeReferralController`: a dashboard pumped on its own (as most
/// widget tests do) works without the feature wired up.
GoogleReviewController? maybeGoogleReviewController(BuildContext context) {
  try {
    return Provider.of<GoogleReviewController>(context, listen: false);
  } on ProviderNotFoundException {
    return null;
  }
}

/// Sends one analytics event. Injectable so tests can see what was sent.
typedef GoogleReviewCapture = void Function(
  AppEvent event,
  Map<String, Object?> properties,
);

void _captureWithAnalytics(AppEvent event, Map<String, Object?> properties) {
  unawaited(Analytics.capture(event, properties));
}

/// Runs the Google review card on the parent dashboard (MOB-72).
///
/// Watches the card's state on the parent's own user document, decides with
/// [evaluateGoogleReviewCard] whether the card shows, and records what the
/// family did with it. The dashboard only reports what happened ([cardShown],
/// [openReviewPage], [dismiss]); it never decides whether to ask.
class GoogleReviewController extends ChangeNotifier {
  GoogleReviewController({
    required GoogleReviewService service,
    GoogleReviewCapture? capture,
  })  : _service = service,
        _capture = capture ?? _captureWithAnalytics;

  final GoogleReviewService _service;
  final GoogleReviewCapture _capture;

  String? _parentId;
  StreamSubscription<GoogleReviewCardRecord>? _subscription;

  /// Null until the user document has been read, and again if reading it
  /// fails. The card stays hidden while this is unknown: showing it to a
  /// family who may already have answered would break "it never comes back".
  GoogleReviewCardRecord? _record;

  /// The answer given in this session. Hides the card at once, and keeps it
  /// hidden even if saving the answer fails.
  GoogleReviewOutcome? _answeredThisSession;

  bool _shownHandled = false;
  bool _isOpening = false;

  /// Called from the provider whenever who is signed in changes. Only a
  /// parent's document is ever watched.
  ///
  /// Never notifies: it runs while the provider is building. What it starts
  /// reports back later, through the stream.
  void update({required AppUser? user}) {
    final parentId = user != null && user.role == 'parent' ? user.uid : null;
    if (parentId == _parentId) return;

    unawaited(_subscription?.cancel());
    _subscription = null;
    _parentId = parentId;
    _record = null;
    _answeredThisSession = null;
    _shownHandled = false;
    if (parentId == null) return;

    _subscription = _service.watch(parentId).listen(
      (record) {
        // The document changes for many reasons (a new message, a new
        // device); only a change to the card is worth a rebuild.
        if (record == _record) return;
        _record = record;
        notifyListeners();
      },
      onError: (Object error) {
        debugPrint('[GoogleReviewController] state read failed: $error');
        _record = null;
        notifyListeners();
      },
    );
  }

  /// Whether the dashboard shows the card. [activeTermStart] is the first day
  /// of the term now running, or null between terms.
  bool shouldShowCard({required DateTime? activeTermStart}) {
    final record = _record;
    if (record == null) return false;

    final decision = evaluateGoogleReviewCard(
      GoogleReviewCardInput(
        isParent: _parentId != null,
        accountCreatedAt: record.accountCreatedAt,
        activeTermStart: activeTermStart,
        outcome: _answeredThisSession ?? record.outcome,
      ),
    );
    return decision == GoogleReviewCardDecision.show;
  }

  /// The card is on screen. Records the first showing and reports it, once
  /// per family; every later call does nothing.
  void cardShown() {
    final parentId = _parentId;
    final record = _record;
    if (parentId == null || record == null) return;
    if (record.shown || _shownHandled) return;
    _shownHandled = true;
    unawaited(_recordShown(parentId));
  }

  Future<void> _recordShown(String parentId) async {
    try {
      await _service.recordShown(parentId);
    } catch (error) {
      // Refused when another device recorded it first, which also means that
      // device reported it.
      debugPrint('[GoogleReviewController] first showing not saved: $error');
      return;
    }
    // Only after the server has accepted the first showing. The rules accept
    // it once per family, so this is sent once per family too.
    _capture(AppEvent.googleReviewCardShown, const {});
  }

  /// The parent tapped the card. Opens the review page; once it has opened,
  /// the card is gone for good.
  Future<void> openReviewPage(BuildContext context) async {
    final parentId = _parentId;
    if (parentId == null || _isOpening || _answeredThisSession != null) {
      return;
    }
    final messenger = ScaffoldMessenger.maybeOf(context);

    _isOpening = true;
    bool opened;
    try {
      opened = await _service.openReviewPage();
    } catch (error) {
      debugPrint('[GoogleReviewController] review page failed: $error');
      opened = false;
    } finally {
      _isOpening = false;
    }

    _capture(AppEvent.googleReviewCardTapped, {'opened': opened});
    if (!opened) {
      // The card stays, so the parent can try again.
      messenger?.showSnackBar(
        const SnackBar(
          content: Text("Couldn't open Google reviews. Please try again."),
        ),
      );
      return;
    }
    _answer(parentId, GoogleReviewOutcome.tapped);
  }

  /// The parent closed the card. It does not come back.
  void dismiss() {
    final parentId = _parentId;
    if (parentId == null || _answeredThisSession != null) return;
    _capture(AppEvent.googleReviewCardDismissed, const {});
    _answer(parentId, GoogleReviewOutcome.dismissed);
  }

  void _answer(String parentId, GoogleReviewOutcome outcome) {
    _answeredThisSession = outcome;
    notifyListeners();
    // Not awaited: offline, the write waits for a connection, and the card
    // must still go now.
    unawaited(
      _service.recordOutcome(parentId, outcome).then(
        (_) {},
        onError: (Object error) {
          debugPrint('[GoogleReviewController] answer not saved: $error');
        },
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_subscription?.cancel());
    super.dispose();
  }
}
