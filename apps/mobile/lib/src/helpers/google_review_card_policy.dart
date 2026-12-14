import 'package:flutter/foundation.dart';

/// When the parent dashboard asks a family for a Google review (MOB-72).
///
/// Pure, like `referral_prompt_policy.dart`: every rule about *whether* to
/// show the card lives here and is tested without Firestore or a signed-in
/// parent. The controller only gathers the facts and acts on the answer.
///
/// Every family is asked, once, after their first term. Nothing here looks at
/// how happy a family is: Google does not allow asking only satisfied
/// customers, so no rule may ever be added that does.

/// How a family answered the card. Either one is final.
enum GoogleReviewOutcome {
  /// They opened the Google review page.
  tapped('tapped'),

  /// They closed the card.
  dismissed('dismissed');

  const GoogleReviewOutcome(this.wireName);

  /// The value stored in `googleReviewCard.outcome`.
  final String wireName;
}

/// Why the card is or is not shown, in the order the rules are checked.
enum GoogleReviewCardDecision {
  show,
  notParent,
  alreadyTapped,
  alreadyDismissed,
  noActiveTerm,
  joinedThisTerm,
}

/// The facts the decision needs.
@immutable
class GoogleReviewCardInput {
  final bool isParent;

  /// When the parent's account was created, or null when the account has no
  /// creation date.
  final DateTime? accountCreatedAt;

  /// The first day of the term that is running now, or null between terms.
  final DateTime? activeTermStart;

  /// What the family has already done with the card, or null if nothing.
  final GoogleReviewOutcome? outcome;

  const GoogleReviewCardInput({
    required this.isParent,
    required this.accountCreatedAt,
    required this.activeTermStart,
    required this.outcome,
  });
}

/// Whether the dashboard shows the Google review card.
///
/// "After their first term" means the account existed before the term now
/// running began, so the family has finished at least one term.
GoogleReviewCardDecision evaluateGoogleReviewCard(GoogleReviewCardInput input) {
  if (!input.isParent) return GoogleReviewCardDecision.notParent;

  switch (input.outcome) {
    case GoogleReviewOutcome.tapped:
      return GoogleReviewCardDecision.alreadyTapped;
    case GoogleReviewOutcome.dismissed:
      return GoogleReviewCardDecision.alreadyDismissed;
    case null:
      break;
  }

  final termStart = input.activeTermStart;
  // Between terms there is no "current term" to have joined before.
  if (termStart == null) return GoogleReviewCardDecision.noActiveTerm;

  final createdAt = input.accountCreatedAt;
  // An account with no creation date predates the field, so the family has
  // been here longer than a term.
  if (createdAt != null && !createdAt.isBefore(termStart)) {
    return GoogleReviewCardDecision.joinedThisTerm;
  }

  return GoogleReviewCardDecision.show;
}
