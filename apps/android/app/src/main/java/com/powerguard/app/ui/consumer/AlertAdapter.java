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
import com.powerguard.app.databinding.ItemAlertBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class AlertAdapter extends RecyclerView.Adapter<AlertAdapter.ViewHolder> {

    private final List<ConsumerModels.AlertItem> items = new ArrayList<>();

    public void submitList(@NonNull List<ConsumerModels.AlertItem> newItems) {
        List<ConsumerModels.AlertItem> copy = new ArrayList<>(newItems);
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
        ItemAlertBinding binding = ItemAlertBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        ConsumerModels.AlertItem alert = items.get(position);
        Context ctx = holder.itemView.getContext();

        String sev = alert.severity != null ? alert.severity.toUpperCase(Locale.ROOT) : "MEDIUM";
        holder.binding.tvAlertSeverity.setText(sev);
        holder.binding.tvAlertStatus.setText(alert.status != null ? alert.status : "NEW");
        holder.binding.tvAlertTime.setText(alert.createdAt != null && alert.createdAt.length() >= 16
                ? alert.createdAt.substring(0, 16).replace("T", " ")
                : (alert.createdAt != null ? alert.createdAt : ""));
        holder.binding.tvAlertTitle.setText(alert.title != null ? alert.title : "Alert");
        holder.binding.tvAlertDescription.setText(alert.description != null ? alert.description : "");

        boolean critical = "CRITICAL".equals(sev) || "HIGH".equals(sev);
        int textColor = ContextCompat.getColor(ctx, critical ? R.color.pg_status_critical : R.color.pg_status_warning);
        int bgColor = ContextCompat.getColor(ctx, critical ? R.color.pg_status_critical_bg : R.color.pg_status_warning_bg);
        holder.binding.tvAlertSeverity.setTextColor(textColor);
        holder.binding.tvAlertSeverity.setBackgroundTintList(ColorStateList.valueOf(bgColor));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemAlertBinding binding;

        ViewHolder(ItemAlertBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
