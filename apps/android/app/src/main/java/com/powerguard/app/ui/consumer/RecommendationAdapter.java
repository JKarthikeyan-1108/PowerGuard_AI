package com.powerguard.app.ui.consumer;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.databinding.ItemRecommendationBinding;
import com.powerguard.app.utils.EnergyFormatter;

import java.util.ArrayList;
import java.util.List;

public class RecommendationAdapter extends RecyclerView.Adapter<RecommendationAdapter.ViewHolder> {

    private final List<ConsumerModels.RecommendationItem> items = new ArrayList<>();

    public void submitList(@NonNull List<ConsumerModels.RecommendationItem> newItems) {
        List<ConsumerModels.RecommendationItem> copy = new ArrayList<>(newItems);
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
        ItemRecommendationBinding binding = ItemRecommendationBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        ConsumerModels.RecommendationItem item = items.get(position);
        holder.binding.tvRecType.setText(item.type != null ? item.type : "INSIGHT");
        holder.binding.tvRecTitle.setText(item.title != null ? item.title : "");
        holder.binding.tvRecContent.setText(item.content != null ? item.content : "");
        if (item.estimatedSavings != null && item.estimatedSavings > 0) {
            holder.binding.tvRecSavings.setVisibility(View.VISIBLE);
            holder.binding.tvRecSavings.setText(holder.itemView.getContext().getString(
                    R.string.consumer_rec_savings_fmt,
                    formatSavingsValue(item.estimatedSavings)
            ));
        } else {
            holder.binding.tvRecSavings.setVisibility(View.GONE);
        }
    }

    @NonNull
    public static String formatSavingsValue(double estimatedSavings) {
        return EnergyFormatter.formatInr(estimatedSavings);
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemRecommendationBinding binding;

        ViewHolder(ItemRecommendationBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
