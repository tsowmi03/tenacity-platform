import 'package:flutter/material.dart';
import 'package:tenacity/src/ui/theme/design_tokens.dart';

/// The Google review card on the parent dashboard (MOB-72). Presentation
/// only: what a tap or a dismissal does comes from `GoogleReviewController`.
///
/// The wording asks every family the same plain question. It must never
/// offer anything for a review, or ask only families who are pleased:
/// Google's rules allow neither.

const googleReviewCardHeadline = 'Review Tenacity on Google';
const googleReviewCardBody =
    'An honest review helps other families decide whether Tenacity is right '
    'for them.';
const googleReviewCardAction = 'Leave a review';
const googleReviewCardDismiss = 'No thanks';

/// One of the dashboard's pale cards, like the latest feedback note, so it
/// reads as part of the page rather than as an offer. The solid blue block
/// stays the referral card's alone.
class GoogleReviewCard extends StatefulWidget {
  /// Opens the Google review page.
  final VoidCallback onOpen;

  /// Closes the card for good.
  final VoidCallback onDismiss;

  /// Called once, after the first frame the card is on screen.
  final VoidCallback? onShown;

  const GoogleReviewCard({
    super.key,
    required this.onOpen,
    required this.onDismiss,
    this.onShown,
  });

  @override
  State<GoogleReviewCard> createState() => _GoogleReviewCardState();
}

class _GoogleReviewCardState extends State<GoogleReviewCard> {
  @override
  void initState() {
    super.initState();
    // After the frame, because the listener notifies a controller, and
    // notifying one while the dashboard is still building throws.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) widget.onShown?.call();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      key: const Key('google-review-card'),
      color: AppColors.blue50,
      borderRadius: BorderRadius.circular(AppRadii.md),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding:
            const EdgeInsets.fromLTRB(18, AppSpacing.lg, 18, AppSpacing.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.star_outline_rounded,
                    size: 22,
                    color: AppColors.blue,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    googleReviewCardHeadline,
                    style: AppText.display(fontSize: 18),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              googleReviewCardBody,
              style: AppText.body(fontSize: 14).copyWith(height: 1.45),
            ),
            const SizedBox(height: AppSpacing.md),
            // Wraps rather than squeezing, so both buttons keep their full
            // labels at large text sizes and on a narrow phone.
            Wrap(
              spacing: AppSpacing.sm,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Semantics(
                  button: true,
                  enabled: true,
                  label: 'Leave a review on Google. Opens outside the app.',
                  onTap: widget.onOpen,
                  excludeSemantics: true,
                  child: FilledButton.icon(
                    key: const Key('google-review-card-open'),
                    onPressed: widget.onOpen,
                    icon: const Icon(Icons.open_in_new_rounded, size: 16),
                    label: const Text(googleReviewCardAction),
                  ),
                ),
                Semantics(
                  button: true,
                  enabled: true,
                  label: 'No thanks. Hide the Google review card for good.',
                  onTap: widget.onDismiss,
                  excludeSemantics: true,
                  child: TextButton(
                    key: const Key('google-review-card-dismiss'),
                    onPressed: widget.onDismiss,
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.text,
                      minimumSize: const Size(0, AppSizes.minTouchTarget),
                    ),
                    child: const Text(googleReviewCardDismiss),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
