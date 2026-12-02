import 'package:material_ui/material_ui.dart';

class ProvenanceBadge extends StatelessWidget {
  final bool isSimulated;
  final String? labelOverride;

  const ProvenanceBadge({
    super.key,
    required this.isSimulated,
    this.labelOverride,
  });

  @override
  Widget build(BuildContext context) {
    final bg = isSimulated ? const Color(0xFFFEF3C7) : const Color(0xFFDCFCE7);
    final fg = isSimulated ? const Color(0xFFB45309) : const Color(0xFF15803D);
    final text = labelOverride ?? (isSimulated ? 'SIMULATED' : 'LIVE HARDWARE');

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: fg,
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.4,
        ),
      ),
    );
  }
}
