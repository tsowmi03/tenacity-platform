import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenacity/src/ui/reviews/google_review_card.dart';

class _Calls {
  int opened = 0;
  int dismissed = 0;
  int shown = 0;
}

Future<_Calls> _pumpCard(
  WidgetTester tester, {
  Size size = const Size(402, 874),
  double textScale = 1.0,
  double spaceAbove = 0,
}) async {
  final calls = _Calls();

  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context)
            .copyWith(textScaler: TextScaler.linear(textScale)),
        child: child!,
      ),
      home: Scaffold(
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(22),
          child: Column(
            children: [
              SizedBox(height: spaceAbove),
              GoogleReviewCard(
                onOpen: () => calls.opened++,
                onDismiss: () => calls.dismissed++,
                onShown: () => calls.shown++,
              ),
              // Room to scroll the card to the top of the screen.
              if (spaceAbove > 0) SizedBox(height: size.height),
            ],
          ),
        ),
      ),
    ),
  );
  await tester.pump();

  return calls;
}

void main() {
  testWidgets('renders the request and both buttons', (tester) async {
    await _pumpCard(tester);

    expect(find.byKey(const Key('google-review-card')), findsOneWidget);
    expect(find.text('Review Tenacity on Google'), findsOneWidget);
    expect(find.text(googleReviewCardBody), findsOneWidget);
    expect(find.text('Leave a review'), findsOneWidget);
    expect(find.text('No thanks'), findsOneWidget);
  });

  testWidgets('tapping "Leave a review" opens the review page', (tester) async {
    final calls = await _pumpCard(tester);

    await tester.tap(find.byKey(const Key('google-review-card-open')));
    await tester.pump();

    expect(calls.opened, 1);
    expect(calls.dismissed, 0);
  });

  testWidgets('tapping "No thanks" dismisses the card', (tester) async {
    final calls = await _pumpCard(tester);

    await tester.tap(find.byKey(const Key('google-review-card-dismiss')));
    await tester.pump();

    expect(calls.dismissed, 1);
    expect(calls.opened, 0);
  });

  testWidgets('reports being shown once, not on every rebuild', (tester) async {
    final calls = await _pumpCard(tester);
    expect(calls.shown, 1);

    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    // A rebuild from above, as a dashboard refresh causes.
    tester.element(find.byType(GoogleReviewCard)).markNeedsBuild();
    await tester.pump();

    expect(calls.shown, 1);
  });

  testWidgets('a card built below the screen is not shown until scrolled to',
      (tester) async {
    // Built, as a scrolling list builds what lies just past the screen, but
    // two screens down.
    final calls = await _pumpCard(tester, spaceAbove: 1800);
    expect(find.byType(GoogleReviewCard), findsOneWidget);
    expect(calls.shown, 0);

    await tester.pump(const Duration(seconds: 1));
    expect(calls.shown, 0);

    await tester.ensureVisible(find.byType(GoogleReviewCard));
    await tester.pump();
    expect(calls.shown, 1);

    // Scrolling away and back does not count it again.
    await tester.drag(find.byType(SingleChildScrollView), const Offset(0, 600));
    await tester.pump();
    await tester.ensureVisible(find.byType(GoogleReviewCard));
    await tester.pump();
    expect(calls.shown, 1);
  });

  testWidgets('both buttons are labelled for a screen reader', (tester) async {
    final semantics = tester.ensureSemantics();
    final calls = await _pumpCard(tester);

    final open = find.bySemanticsLabel(
      'Leave a review on Google. Opens outside the app.',
    );
    final dismiss = find.bySemanticsLabel(
      'No thanks. Hide the Google review card for good.',
    );
    expect(open, findsOneWidget);
    expect(dismiss, findsOneWidget);
    expect(
      tester.getSemantics(open),
      containsSemantics(isButton: true, isEnabled: true, hasTapAction: true),
    );
    expect(
      tester.getSemantics(dismiss),
      containsSemantics(isButton: true, isEnabled: true, hasTapAction: true),
    );

    await tester.tap(dismiss);
    expect(calls.dismissed, 1);
    semantics.dispose();
  });

  testWidgets('offers nothing in return and asks every family alike',
      (tester) async {
    await _pumpCard(tester);

    // Google's rules: no reward for a review, and no asking only the happy.
    final words = [
      googleReviewCardHeadline,
      googleReviewCardBody,
      googleReviewCardAction,
      googleReviewCardDismiss,
    ].join(' ').toLowerCase();
    for (final banned in [
      r'$',
      'free',
      'reward',
      'discount',
      'happy',
      'enjoy',
      'love',
      'star',
    ]) {
      expect(words.contains(banned), isFalse, reason: 'mentions "$banned"');
    }
  });

  for (final viewport in const [Size(320, 640), Size(402, 874)]) {
    testWidgets(
        'fits ${viewport.width.toInt()}x${viewport.height.toInt()} at twice '
        'the text size', (tester) async {
      await _pumpCard(tester, size: viewport, textScale: 2);

      expect(tester.takeException(), isNull);
      expect(find.text('Leave a review'), findsOneWidget);
      expect(find.text('No thanks'), findsOneWidget);
    });
  }
}
