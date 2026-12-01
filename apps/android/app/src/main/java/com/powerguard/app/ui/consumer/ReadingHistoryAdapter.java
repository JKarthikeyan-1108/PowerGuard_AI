package com.powerguard.app.ui.consumer;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.databinding.ItemReadingHistoryBinding;
import com.powerguard.app.utils.EnergyFormatter;

import java.util.ArrayList;
import java.util.List;

public class ReadingHistoryAdapter extends RecyclerView.Adapter<ReadingHistoryAdapter.ViewHolder> {

    private final List<ConsumerModels.MeterReading> items = new ArrayList<>();

    public void submitList(@NonNull List<ConsumerModels.MeterReading> newItems) {
        List<ConsumerModels.MeterReading> copy = new ArrayList<>(newItems);
        int oldSize = items.size();
        items.clear();
        if (oldSize > 0) {
            notifyItemRangeRemoved(0, oldSize);
        }
        items.addAll(copy);
        if (!copy.isEmpty()) {
            notifyItemRangeInserted(0, copy.size());
        }
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemReadingHistoryBinding binding = ItemReadingHistoryBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        ConsumerModels.MeterReading r = items.get(position);
        Context ctx = holder.itemView.getContext();

        holder.binding.tvReadingTimestamp.setText(r.timestamp != null ? r.timestamp : "—");
        double v = r.voltage != null ? r.voltage : 0.0;
        double c = r.current != null ? r.current : 0.0;
        double pf = r.powerFactor != null ? r.powerFactor : 0.0;
        double f = r.frequency != null ? r.frequency : 50.0;

        holder.binding.tvReadingMetrics.setText(String.format(
                "%s V · %s A · %s kW · PF %s · %s Hz",
                EnergyFormatter.formatVoltage(v),
                EnergyFormatter.formatCurrent(c),
                EnergyFormatter.formatPowerKw(r.value),
                EnergyFormatter.formatPowerFactor(pf),
                EnergyFormatter.formatFrequency(f)
        ));

        int color = ContextCompat.getColor(ctx, r.isAnomaly ? R.color.pg_status_critical : R.color.pg_energy_primary);
        int bg = ContextCompat.getColor(ctx, r.isAnomaly ? R.color.pg_status_critical_bg : R.color.pg_energy_tint);
        holder.binding.tvReadingBadge.setText(r.isAnomaly ? "ANOMALY" : (r.source != null ? r.source : "NORMAL"));
        holder.binding.tvReadingBadge.setTextColor(color);
        holder.binding.tvReadingBadge.setBackgroundTintList(ColorStateList.valueOf(bg));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemReadingHistoryBinding binding;

        ViewHolder(ItemReadingHistoryBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
