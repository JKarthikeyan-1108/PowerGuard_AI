package com.powerguard.app.ui.utility;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.ItemMeterBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class UtilityMeterAdapter extends RecyclerView.Adapter<UtilityMeterAdapter.ViewHolder> {

    public interface OnMeterClickListener {
        void onMeterClick(@NonNull UtilityModels.MeterItem meter);
    }

    private final List<UtilityModels.MeterItem> items = new ArrayList<>();
    private final OnMeterClickListener listener;

    public UtilityMeterAdapter(@NonNull OnMeterClickListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<UtilityModels.MeterItem> newItems) {
        List<UtilityModels.MeterItem> copy = new ArrayList<>(newItems);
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
        ItemMeterBinding binding = ItemMeterBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UtilityModels.MeterItem m = items.get(position);
        Context ctx = holder.itemView.getContext();
        holder.binding.tvMeterSerial.setText(m.serialNumber != null ? m.serialNumber : m.id);
        holder.binding.tvMeterMeta.setText(ctx.getString(
                R.string.utility_meter_meta_fmt,
                m.type != null ? m.type : "RESIDENTIAL"
        ));

        String status = m.status != null ? m.status.toUpperCase(Locale.ROOT) : "ACTIVE";
        holder.binding.tvMeterStatus.setText(status);
        boolean issue = "TAMPERED".equals(status) || "FAULTY".equals(status);
        holder.binding.tvMeterStatus.setTextColor(ContextCompat.getColor(
                ctx, issue ? R.color.pg_status_critical : R.color.pg_energy_primary));
        holder.binding.tvMeterStatus.setBackgroundTintList(ColorStateList.valueOf(ContextCompat.getColor(
                ctx, issue ? R.color.pg_status_critical_bg : R.color.pg_energy_tint)));
        holder.itemView.setOnClickListener(v -> listener.onMeterClick(m));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemMeterBinding binding;

        ViewHolder(ItemMeterBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
