package com.powerguard.app.ui.components;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;

import com.github.mikephil.charting.charts.BarChart;
import com.github.mikephil.charting.charts.LineChart;
import com.github.mikephil.charting.components.XAxis;
import com.github.mikephil.charting.data.LineDataSet;
import com.powerguard.app.R;

/**
 * Applies PowerGuard Material 3 Light/Dark design tokens consistently to MPAndroidChart views.
 */
public final class ChartStyleHelper {

    private ChartStyleHelper() {}

    public static void styleLineChart(@NonNull Context context, @NonNull LineChart chart) {
        int textSecondary = ContextCompat.getColor(context, R.color.pg_text_secondary);
        int gridColor = ContextCompat.getColor(context, R.color.pg_border_subtle);

        chart.getDescription().setEnabled(false);
        chart.setTouchEnabled(true);
        chart.setDragEnabled(true);
        chart.setScaleEnabled(false);
        chart.setPinchZoom(false);
        chart.setDrawGridBackground(false);
        chart.setExtraBottomOffset(8f);
        chart.getLegend().setTextColor(textSecondary);
        chart.getLegend().setYOffset(6f);

        XAxis xAxis = chart.getXAxis();
        xAxis.setPosition(XAxis.XAxisPosition.BOTTOM);
        xAxis.setDrawGridLines(false);
        xAxis.setTextColor(textSecondary);
        xAxis.setTextSize(10f);

        chart.getAxisLeft().setTextColor(textSecondary);
        chart.getAxisLeft().setGridColor(gridColor);
        chart.getAxisLeft().setDrawAxisLine(false);
        chart.getAxisRight().setEnabled(false);
    }

    public static void styleBarChart(@NonNull Context context, @NonNull BarChart chart) {
        int textSecondary = ContextCompat.getColor(context, R.color.pg_text_secondary);
        int gridColor = ContextCompat.getColor(context, R.color.pg_border_subtle);

        chart.getDescription().setEnabled(false);
        chart.setDrawGridBackground(false);
        chart.setFitBars(true);
        chart.setExtraBottomOffset(8f);
        chart.getLegend().setTextColor(textSecondary);
        chart.getLegend().setYOffset(6f);

        XAxis xAxis = chart.getXAxis();
        xAxis.setPosition(XAxis.XAxisPosition.BOTTOM);
        xAxis.setDrawGridLines(false);
        xAxis.setTextColor(textSecondary);

        chart.getAxisLeft().setTextColor(textSecondary);
        chart.getAxisLeft().setGridColor(gridColor);
        chart.getAxisLeft().setDrawAxisLine(false);
        chart.getAxisRight().setEnabled(false);
    }

    public static void applyPrimaryEnergySeriesStyle(@NonNull Context context, @NonNull LineDataSet dataSet) {
        int energyGreen = ContextCompat.getColor(context, R.color.pg_energy_primary);
        int fillTint = ContextCompat.getColor(context, R.color.pg_energy_tint);
        dataSet.setColor(energyGreen);
        dataSet.setLineWidth(2.2f);
        dataSet.setDrawCircles(false);
        dataSet.setMode(LineDataSet.Mode.CUBIC_BEZIER);
        dataSet.setDrawFilled(true);
        dataSet.setFillColor(fillTint);
        dataSet.setDrawValues(false);
    }
}
