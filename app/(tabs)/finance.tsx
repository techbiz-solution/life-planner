import { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Modal,
    TextInput,
    SafeAreaView,
    Alert,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

type Wallet = {
    id: string;
    name: string;
    balance: number;
    currency: string;
};

type Transaction = {
    id: string;
    amount: number;
    type: 'income' | 'expense';
    note: string | null;
    date: string;
    created_at: string;
};

export default function FinanceScreen() {
    const { user } = useAuth();
    const [wallets, setWallets] = useState<Wallet[]>([]);
    const [selectedWallet, setSelectedWallet] = useState<Wallet | null>(null);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(false);

    // Modal State
    const [modalVisible, setModalVisible] = useState(false);
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [type, setType] = useState<'income' | 'expense'>('expense');

    useEffect(() => {
        if (user) {
            loadWallets();
        }
    }, [user]);

    useEffect(() => {
        if (selectedWallet) {
            loadTransactions(selectedWallet.id);
        }
    }, [selectedWallet]);

    const loadWallets = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('wallets')
            .select('*')
            .eq('owner_user_id', user?.id)
            .is('deleted_at', null)
            .order('created_at', { ascending: true });

        if (error) {
            Alert.alert('Error', error.message);
        } else if (data && data.length > 0) {
            setWallets(data);
            if (!selectedWallet) setSelectedWallet(data[0]);
        } else {
            // No wallets? Prompt or create default
            setWallets([]);
        }
        setLoading(false);
    };

    const createDefaultWallet = async () => {
        if (!user) {
            Alert.alert('Auth', 'No user logged in');
            return;
        }

        console.log('Creating wallet for:', user.id);

        const { data, error } = await supabase
            .from('wallets')
            .insert({
                name: 'Personal Wallet',
                balance: 0,
                owner_user_id: user.id,
            })
            .select()
            .single();

        if (error) {
            console.error('Wallet Error:', error);
            Alert.alert('Error creating wallet', error.message);
        } else {
            console.log('Wallet created:', data);
            setWallets([data]);
            setSelectedWallet(data);
        }
    };

    const loadTransactions = async (walletId: string) => {
        const { data, error } = await supabase
            .from('transactions')
            .select('*')
            .eq('wallet_id', walletId)
            .is('deleted_at', null)
            .order('date', { ascending: false });

        if (error) {
            console.log('Error loading transactions:', error.message);
        } else {
            setTransactions(data || []);
        }
    };

    const addTransaction = async () => {
        if (!amount || !selectedWallet || !user) return;
        const numAmount = parseFloat(amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            Alert.alert('Invalid Amount', 'Please enter a positive number');
            return;
        }

        const newBalance =
            type === 'income'
                ? selectedWallet.balance + numAmount
                : selectedWallet.balance - numAmount;

        // 1. Insert Transaction
        const { error: txError } = await supabase.from('transactions').insert({
            wallet_id: selectedWallet.id,
            amount: numAmount,
            type,
            note,
            created_by: user.id,
            date: new Date().toISOString(),
        });

        if (txError) {
            Alert.alert('Error', txError.message);
            return;
        }

        // 2. Update Wallet Balance
        const { error: walletError } = await supabase
            .from('wallets')
            .update({ balance: newBalance })
            .eq('id', selectedWallet.id);

        if (walletError) {
            Alert.alert('Error updating balance', walletError.message);
        }

        // Reset UI
        setAmount('');
        setNote('');
        setModalVisible(false);

        // Refresh Data
        loadWallets(); // Re-fetch all to help sync balance display
        loadTransactions(selectedWallet.id);
    };

    const renderTransaction = ({ item }: { item: Transaction }) => (
        <View style={styles.txCard}>
            <View style={[styles.txIcon, { backgroundColor: item.type === 'income' ? '#D1FAE5' : '#FEE2E2' }]}>
                <Ionicons
                    name={item.type === 'income' ? 'arrow-down' : 'arrow-up'}
                    size={20}
                    color={item.type === 'income' ? '#059669' : '#DC2626'}
                />
            </View>
            <View style={styles.txContent}>
                <Text style={styles.txNote}>{item.note || 'Untitled Transaction'}</Text>
                <Text style={styles.txDate}>{new Date(item.date).toLocaleDateString()}</Text>
            </View>
            <Text
                style={[
                    styles.txAmount,
                    { color: item.type === 'income' ? '#059669' : '#DC2626' },
                ]}
            >
                {item.type === 'income' ? '+' : '-'} {Math.abs(item.amount).toFixed(2)}
            </Text>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView>
                {/* Header / Wallet Card */}
                <View style={styles.header}>
                    <Text style={styles.headerTitle}>Finance</Text>
                </View>

                {wallets.length === 0 ? (
                    <View style={styles.emptyWalletContainer}>
                        <Text style={styles.emptyText}>No wallets found.</Text>
                        <TouchableOpacity style={styles.createButton} onPress={createDefaultWallet}>
                            <Text style={styles.buttonText}>Create Personal Wallet</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.walletCard}>
                        <Text style={styles.walletName}>{selectedWallet?.name}</Text>
                        <Text style={styles.walletBalance}>
                            {selectedWallet?.currency} {selectedWallet?.balance?.toFixed(2)}
                        </Text>
                        <Text style={styles.walletLabel}>Total Balance</Text>
                    </View>
                )}

                {/* Transactions List */}
                {selectedWallet && (
                    <View style={styles.txListContainer}>
                        <Text style={styles.sectionTitle}>Recent Transactions</Text>
                        <FlatList
                            data={transactions}
                            renderItem={renderTransaction}
                            keyExtractor={(item) => item.id}
                            scrollEnabled={false} // Since we are in a ScrollView
                            ListEmptyComponent={
                                <Text style={styles.emptyListText}>No transactions yet.</Text>
                            }
                        />
                    </View>
                )}
            </ScrollView>

            {/* FAB to Add Transaction */}
            {selectedWallet && (
                <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                    <Ionicons name="add" size={30} color="#fff" />
                </TouchableOpacity>
            )}

            {/* Add Transaction Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.centeredView}>
                    <View style={styles.modalView}>
                        <Text style={styles.modalTitle}>New Transaction</Text>

                        <View style={styles.typeSelector}>
                            <TouchableOpacity
                                style={[styles.typeBtn, type === 'expense' && styles.typeBtnActiveExpense]}
                                onPress={() => setType('expense')}
                            >
                                <Text style={[styles.typeText, type === 'expense' && styles.typeTextActive]}>
                                    Expense
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.typeBtn, type === 'income' && styles.typeBtnActiveIncome]}
                                onPress={() => setType('income')}
                            >
                                <Text style={[styles.typeText, type === 'income' && styles.typeTextActive]}>
                                    Income
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <TextInput
                            style={styles.amountInput}
                            placeholder="0.00"
                            keyboardType="numeric"
                            value={amount}
                            onChangeText={setAmount}
                        />

                        <TextInput
                            style={styles.input}
                            placeholder="Note (e.g. Lunch)"
                            value={note}
                            onChangeText={setNote}
                        />

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelButton}
                                onPress={() => setModalVisible(false)}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveButton} onPress={addTransaction}>
                                <Text style={styles.buttonText}>Save</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f9fafb' },
    header: { padding: 16, backgroundColor: '#fff' },
    headerTitle: { fontSize: 28, fontWeight: 'bold' },

    walletCard: {
        margin: 16,
        padding: 24,
        backgroundColor: '#007AFF',
        borderRadius: 20,
        shadowColor: '#007AFF',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    walletName: { color: 'rgba(255,255,255,0.8)', fontSize: 16, marginBottom: 8 },
    walletBalance: { color: '#fff', fontSize: 36, fontWeight: 'bold' },
    walletLabel: { color: 'rgba(255,255,255,0.8)', marginTop: 4 },

    emptyWalletContainer: { padding: 20, alignItems: 'center' },
    createButton: { backgroundColor: '#007AFF', padding: 12, borderRadius: 8, marginTop: 10 },

    txListContainer: { padding: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 12, color: '#374151' },

    txCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 12,
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    txIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    txContent: { flex: 1 },
    txNote: { fontSize: 16, fontWeight: '500', color: '#111' },
    txDate: { fontSize: 12, color: '#6B7280' },
    txAmount: { fontSize: 16, fontWeight: '600' },

    emptyListText: { textAlign: 'center', color: '#9CA3AF', marginTop: 20 },
    emptyText: { color: '#666' },

    fab: {
        position: 'absolute',
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        right: 20,
        bottom: 20,
        backgroundColor: '#007AFF',
        borderRadius: 28,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },

    // Modal
    centeredView: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalView: {
        backgroundColor: 'white',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
    },
    modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },

    typeSelector: { flexDirection: 'row', marginBottom: 20, backgroundColor: '#F3F4F6', borderRadius: 8, padding: 4 },
    typeBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 6 },
    typeBtnActiveExpense: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
    typeBtnActiveIncome: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
    typeText: { fontWeight: '600', color: '#6B7280' },
    typeTextActive: { color: '#000' },

    amountInput: {
        fontSize: 32,
        fontWeight: 'bold',
        textAlign: 'center',
        marginVertical: 16,
        color: '#374151',
    },
    input: {
        borderColor: '#E5E7EB',
        borderWidth: 1,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        marginBottom: 20,
        backgroundColor: '#F9FAFB',
    },
    modalActions: { flexDirection: 'row', gap: 12 },
    saveButton: { flex: 1, backgroundColor: '#007AFF', borderRadius: 12, padding: 16, alignItems: 'center' },
    buttonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    cancelButton: { flex: 1, backgroundColor: '#F3F4F6', borderRadius: 12, padding: 16, alignItems: 'center' },
    cancelButtonText: { color: '#374151', fontWeight: 'bold', fontSize: 16 },
});
