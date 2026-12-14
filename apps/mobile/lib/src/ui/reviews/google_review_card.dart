import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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

  /// Called once, the first time at least half the card is inside the
  /// visible part of the page. Being built is not enough: a scrolling list
  /// builds what lies just below the screen before anyone scrolls to it.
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
  /// The page the card scrolls in, or null when it is not in one.
  ScrollPosition? _position;
  bool _reported = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final position = Scrollable.maybeOf(context)?.position;
    if (position == _position) return;
    _position?.removeListener(_reportIfOnScreen);
    _position = position;
    if (!_reported) position?.addListener(_reportIfOnScreen);
  }

  @override
  void dispose() {
    _position?.removeListener(_reportIfOnScreen);
    super.dispose();
  }

  void _reportIfOnScreen() {
    if (_reported || !mounted || !_isOnScreen()) return;
    _reported = true;
    _position?.removeListener(_reportIfOnScreen);
    widget.onShown?.call();
  }

  /// Whether at least half the card is inside the visible part of the page.
  bool _isOnScreen() {
    final box = context.findRenderObject();
    if (box is! RenderBox || !box.attached || !box.hasSize) return false;

    final position = _position;
    final viewport = RenderAbstractViewport.maybeOf(box);
    // Not in a scrolling page: built means on screen.
    if (position == null || viewport == null) return true;
    if (!position.hasPixels || !position.hasViewportDimension) return false;

    // Where the card sits in the page's scroll, against the stretch of it
    // now on screen.
    final top = viewport.getOffsetToReveal(box, 0).offset;
    final bottom = top + box.size.height;
    final visibleTop = position.pixels;
    final visibleBottom = visibleTop + position.viewportDimension;
    final visible = math.min(bottom, visibleBottom) - math.max(top, visibleTop);
    return visible >= box.size.height / 2;
  }

  @override
  Widget build(BuildContext context) {
    // Checked after each frame the card is built in, as well as on every
    // scroll: content above can load or go and bring the card into view
    // without a scroll. After the frame, because the page is laid out by
    // then, and the listener must not run while the dashboard is building.
    if (!_reported) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _reportIfOnScreen());
    }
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
